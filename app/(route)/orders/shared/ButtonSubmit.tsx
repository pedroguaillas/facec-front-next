"use client";

import { AditionalInformation, OrderPaymentLine, ProductOutput } from '@/types/order';
import { useFormInvoice } from '../context/FormInvoiceContext';
import { invoiceSchema } from '@/schemas/invoice.schema';
import useAxiosAuth from '@/lib/hooks/useAxiosAuth';
import { useRouter, useParams } from 'next/navigation';
import { uploadReceiptFile } from "@/components/payment-receipt/usePaymentReceipt";
import { FaPaperPlane, FaRegSave, FaSpinner } from 'react-icons/fa';
import { useToast } from '@/context/ToastContext';
import { useState } from 'react';
import { Repayment } from '@/types';
import { invoiceStoreServices, invoiceUpdateServices } from '../services/invoiceServices';
import { calculateInvoiceTotals } from '@/helpers/invoiceTotalsHelper';
import { CONSUMIDOR_FINAL_IDENTICATION, NC_FINAL_CONSUMER_ERROR, ORDER_VOUCHER_TYPE_SLUG } from '@/constants';
import { usePlan } from '@/lib/hooks/usePlan';
import { useSession } from 'next-auth/react';
import { PrintTicketPanel } from './PrintTicketPanel';
import { buildPaymentsPayload, mainPayMethod, PAY_METHOD_FINANCIAL_SYSTEM, PaymentLineErrors, round2, sumLines, usePaymentLines, validatePaymentLines } from '../hooks/usePaymentLines';

export const ButtonSubmit = () => {

    const params = useParams();
    const { invoice, selectPoint, selectCustom, productOutputs, aditionalInformation, repayments, voucherTypes, payments, orderPayments, setFormErrors, setErrorProductOutputs, setErrorRepayments, setErrorAditionalInformation, setErrorPayments } = useFormInvoice();
    // Varias formas de pago al crear (factura / nota de venta)
    const { isSplit, isFactura, canSplit, singleRemaining } = usePaymentLines();
    // Venta guardada con varias formas de pago: al editar no se tocan (ni su origen)
    const hasManyPayments = !!params.id && orderPayments.length > 1;
    const axiosAuth = useAxiosAuth();
    const router = useRouter();
    // Acción en curso: guardar (false) o guardar y procesar (true)
    const [pendingSend, setPendingSend] = useState<boolean | null>(null);
    const isPending = pendingSend !== null;
    const { toast } = useToast();
    const { canUseFinance } = usePlan();
    const { data: session } = useSession();
    // Venta recién guardada cuyo ticket se imprime antes de volver a la lista
    const [printOrder, setPrintOrder] = useState<{ id: string | number; serie?: string } | null>(null);
    // Solo factura y nota de crédito son electrónicos (van al SRI); nota de venta y proforma solo se guardan
    const voucherSlug = voucherTypes.find((vt) => vt.id === Number(invoice.voucher_type_id))?.slug;
    const isElectronic = voucherSlug === ORDER_VOUCHER_TYPE_SLUG.FACTURA || voucherSlug === ORDER_VOUCHER_TYPE_SLUG.NOTA_CREDITO;

    const handleSubmit = async (e: React.MouseEvent<HTMLButtonElement, MouseEvent>, send: boolean) => {
        e.preventDefault();

        // 1. Creación del formulario
        // Los totales de la factura siempre se recalculan desde los items actuales
        // para evitar enviar valores desincronizados (p. ej. si el header quedó
        // con totales viejos y los items ya cambiaron).
        const form = {
            ...invoice,
            ...calculateInvoiceTotals(productOutputs),
            products: productOutputs,
            send: send,
            aditionals: aditionalInformation.map(aditional => ({
                id: aditional.id,
                name: aditional.name.trim(),
                description: aditional.description.trim(),
            })),
            point_id: selectPoint?.id,
            repayments,
            // Sin cartera (Facturador) la venta es siempre de contado y sin origen (caja/banco)
            ...(!canUseFinance && { payment_type: 'CONTADO' as const, due_date: undefined, source_type: undefined, source_id: undefined, without_source: true }),
            // Con cartera la forma de pago SRI sale del cobro: efectivo en caja = 01, el resto = 20
            ...(canUseFinance && !hasManyPayments && { pay_method: invoice.payment_type === 'CONTADO' && invoice.source_type === 'cash_register_session' ? 1 : 20 }),
            // Varias formas de pago: el origen va por línea (nada a nivel venta); plazo solo si hay crédito
            ...(isSplit && {
                payment_type: payments.some(line => line.payment_type === 'CREDITO') ? 'CREDITO' as const : 'CONTADO' as const,
                pay_method: mainPayMethod(payments),
                source_type: undefined,
                source_id: undefined,
                receipt: null,
                receipt_number: undefined,
                without_source: true,
                ...(!payments.some(line => line.payment_type === 'CREDITO') && { due_date: undefined }),
            }),
            ...(hasManyPayments && { without_source: true }),
            // Al editar, el backend (OrderUpdateRequest) no recibe caja/banco: el cobro se registra
            // al crear o con "Registrar pago". Exigirlo aquí bloqueaba guardar (ej. ventas duplicadas)
            ...(params.id && { without_source: true }),
        };

        const selectedVoucherType = voucherTypes.find((vt) => vt.id === Number(form.voucher_type_id));
        if (selectedVoucherType?.slug === ORDER_VOUCHER_TYPE_SLUG.NOTA_CREDITO && form.reason) {
            form.reason = form.reason.trim();
        }

        if (selectedVoucherType?.slug === ORDER_VOUCHER_TYPE_SLUG.NOTA_CREDITO && selectCustom?.atts.identication === CONSUMIDOR_FINAL_IDENTICATION) {
            setFormErrors(prev => ({ ...prev, customer_id: NC_FINAL_CONSUMER_ERROR }));
            toast(NC_FINAL_CONSUMER_ERROR, 'error');
            return;
        }

        // Monto menor al total sin otra forma de pago: falta cubrir el resto
        if (canSplit && !isSplit && singleRemaining > 0.009) {
            const message = `Falta cobrar $${singleRemaining.toFixed(2)}: agrega otra forma de pago o sube el monto`;
            setFormErrors(prev => ({ ...prev, payments: message }));
            toast(message, 'error');
            return;
        }

        // 2. Validar el formulario
        // Varias formas de pago: el límite de efectivo se valida por línea, no con la forma de pago de nivel venta
        const parsed = invoiceSchema.safeParse(isSplit ? { ...form, pay_method: PAY_METHOD_FINANCIAL_SYSTEM } : form);
        const linesCheck = isSplit ? validatePaymentLines(payments, form.total, canUseFinance) : { lineErrors: {}, general: undefined };
        setErrorPayments(linesCheck.lineErrors);
        const linesInvalid = !!linesCheck.general || Object.keys(linesCheck.lineErrors).length > 0;
        // Con varias formas de pago guardadas el total no puede cambiar al editar
        const totalLocked = hasManyPayments && Math.abs(round2(form.total - sumLines(orderPayments))) > 0.01;

        if (parsed.success && (linesInvalid || totalLocked)) {
            const message = totalLocked
                ? 'La venta tiene varias formas de pago: el total no puede cambiar al editarla.'
                : linesCheck.general ?? 'Revisa las formas de pago';
            setFormErrors(totalLocked ? { total: message } : { payments: linesCheck.general });
            toast(message, 'error');
            return;
        }

        if (!parsed.success) {
            console.log('Validación ', parsed.error)
            const formatted: Record<string, string> = {};
            parsed.error.errors.forEach(err => {
                formatted[err.path[0] as string] = err.message;
            });
            // Forma de pago oculta (plan Financiero): el límite de efectivo se muestra en caja/banco
            if (canUseFinance && formatted.pay_method && !isSplit) {
                formatted.source_id = 'Desde $500 el cobro debe ir a un banco';
                delete formatted.pay_method;
            }
            // Varias formas de pago: el límite de efectivo se valida por línea
            if (isSplit) delete formatted.pay_method;
            if (linesCheck.general) formatted.payments = linesCheck.general;

            setFormErrors(formatted);
            // Siempre avisar: si el campo con error no está a la vista, parecía que "no guardaba"
            toast(Object.values(formatted).find(Boolean) ?? 'Revisa los datos del formulario', 'error');

            // 🔹 Errores dentro del array `products`
            const productErrors: Record<string, Partial<Record<keyof ProductOutput, string>>> = {};

            parsed.error.errors.forEach((err) => {
                if (err.path[0] === 'products' && typeof err.path[1] === 'number') {
                    const index = err.path[1]; // posición del item
                    const field = err.path[2] as keyof ProductOutput; // campo del producto
                    const productId = form.products[index]?.id;
                    if (productId) {
                        if (!productErrors[productId]) productErrors[productId] = {};
                        productErrors[productId][field] = err.message;
                    }
                }
            });

            setErrorProductOutputs(productErrors); // ← Necesitas este estado para manejar errores por producto

            // 🔹 Errores dentro del array `repaymentErrors`
            const repaymentErrors: Record<string, Partial<Record<keyof Repayment, string>>> = {};

            parsed.error.errors.forEach((err) => {
                if (err.path[0] === 'repayments' && typeof err.path[1] === 'number') {
                    const index = err.path[1]; // posición del item
                    const field = err.path[2] as keyof Repayment; // campo del producto
                    const repaymentId = form.repayments[index]?.id;
                    if (repaymentId) {
                        if (!repaymentErrors[repaymentId]) repaymentErrors[repaymentId] = {};
                        repaymentErrors[repaymentId][field] = err.message;
                    }
                }
            });

            setErrorRepayments(repaymentErrors);

            // 🔹 Errores dentro del array `aditionals`
            const aditionalErrors: Record<string, Partial<Record<keyof AditionalInformation, string>>> = {};

            parsed.error.errors.forEach((err) => {
                if (err.path[0] === 'aditionals' && typeof err.path[1] === 'number') {
                    const index = err.path[1]; // posición del item
                    const field = err.path[2] as keyof AditionalInformation; // campo del producto
                    const aditionalId = form.aditionals[index]?.id;
                    if (aditionalId) {
                        if (!aditionalErrors[aditionalId]) aditionalErrors[aditionalId] = {};
                        aditionalErrors[aditionalId][field] = err.message;
                    }
                }
            });

            setErrorAditionalInformation(aditionalErrors); // ← Necesitas este estado para manejar errores por producto

            return;
        }

        // 3. Enviar el formulario
        setPendingSend(send);
        // Comprobante del pago con banco (solo al crear): se sube primero y el documento lleva su id
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { receipt, receipt_number, payments: _lines, order_payments: _saved, ...payload } = form;
        const withReceipt = !params.id && !isSplit && canUseFinance && payload.payment_type === 'CONTADO' && payload.source_type === 'bank_account';
        const { receipt_id, error: receiptUploadError }: { receipt_id?: number; error?: string } = withReceipt ? await uploadReceiptFile(axiosAuth, receipt) : {};
        if (receiptUploadError) {
            setPendingSend(null);
            setFormErrors(prev => ({ ...prev, receipt: receiptUploadError }));
            toast(receiptUploadError, 'error');
            return;
        }

        // Varias formas de pago: se sube el comprobante de cada línea con banco
        let lines: OrderPaymentLine[] = payments;
        if (isSplit && canUseFinance) {
            const receiptErrors: PaymentLineErrors = {};
            lines = await Promise.all(payments.map(async line => {
                if (line.payment_type !== 'CONTADO' || line.source_type !== 'bank_account' || !line.receipt) return line;
                const uploaded = await uploadReceiptFile(axiosAuth, line.receipt);
                if (uploaded.error) receiptErrors[line.id] = { receipt: uploaded.error };
                return { ...line, receipt_id: uploaded.receipt_id };
            }));
            if (Object.keys(receiptErrors).length) {
                setPendingSend(null);
                setErrorPayments(receiptErrors);
                toast(Object.values(receiptErrors)[0].receipt ?? 'No se pudo subir el comprobante', 'error');
                return;
            }
        }

        const { data, error, errors } = await (params.id
            ? invoiceUpdateServices(axiosAuth, params.id.toString(), payload)
            : isSplit
                ? invoiceStoreServices(axiosAuth, { ...payload, ...buildPaymentsPayload(lines, canUseFinance, isFactura) })
                : invoiceStoreServices(axiosAuth, { ...payload, receipt_id, ...(withReceipt && receipt_number?.trim() && { receipt_number: receipt_number.trim() }) }));
        if (data) {
            toast(send ? 'Venta guardada y enviada a procesar' : 'Venta guardada');
            // Imprime tickets y está en computadora (mouse): ticket listo e impresión automática.
            // En celular/tablet se sigue imprimiendo desde la lista (compartir/abrir el PDF)
            const savedId = data.id ?? params.id?.toString();
            const printsTickets = !!session?.user.permissions.printf && window.matchMedia('(pointer: fine)').matches;
            if (printsTickets && savedId) {
                setPrintOrder({ id: savedId, serie: (data as { serie?: string }).serie });
                return;
            }
            router.push(`/orders`);
            return;
        }
        setPendingSend(null);
        if (errors) {
            setFormErrors(errors);
            // Ej. "La unidad M5452 no está en stock." en products.0.product_id: se muestra en su línea
            const lineErrors: Record<string, Partial<Record<keyof ProductOutput, string>>> = {};
            Object.entries(errors).forEach(([key, message]) => {
                const [root, index, field] = key.split('.');
                const lineId = root === 'products' ? form.products[Number(index)]?.id : undefined;
                if (lineId && field) lineErrors[lineId] = { ...lineErrors[lineId], [field]: message };
            });
            if (Object.keys(lineErrors).length) setErrorProductOutputs(lineErrors);
            // Ej. payments.0.source_id: se muestra en su forma de pago
            const paymentErrors: PaymentLineErrors = {};
            Object.entries(errors).forEach(([key, message]) => {
                const [root, index, field] = key.split('.');
                const lineId = root === 'payments' ? payments[Number(index)]?.id : undefined;
                if (lineId && field) paymentErrors[lineId] = { ...paymentErrors[lineId], [field]: message };
            });
            if (Object.keys(paymentErrors).length) setErrorPayments(paymentErrors);
            // Con inventario: "Stock insuficiente de ..." (errors.products) tiene prioridad
            toast(errors.products ?? Object.values(errors)[0] ?? 'Revisa los datos del formulario', 'error');
        } else {
            // Ej. 422 sin `errors`: "El total de la venta se recalculó a X (IVA diferenciado): ajuste las formas de pago…".
            // Con varias formas de pago el aviso queda también junto a ellas (al crear) o en el total (al editar)
            if (error && isSplit) setFormErrors(prev => ({ ...prev, payments: error }));
            if (error && hasManyPayments) setFormErrors(prev => ({ ...prev, total: error }));
            toast(error ?? 'No se pudo guardar la venta', 'error');
        }
    };

    return (
        <div className="flex flex-col gap-2">
            {printOrder && (
                <PrintTicketPanel orderId={printOrder.id} serie={printOrder.serie} onDone={() => router.push('/orders')} />
            )}
            {isElectronic && (
                <button
                    type="button"
                    onClick={(e) => handleSubmit(e, true)}
                    disabled={isPending}
                    className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-lg text-sm font-semibold bg-primary text-white transition-colors cursor-pointer hover:bg-primaryhover active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                    {pendingSend === true ? <FaSpinner className="animate-spin" /> : <FaPaperPlane />}
                    {pendingSend === true ? 'Procesando…' : 'Guardar y procesar'}
                </button>
            )}
            <button
                type="button"
                onClick={(e) => handleSubmit(e, false)}
                disabled={isPending}
                className={isElectronic
                    ? "inline-flex items-center justify-center gap-2 w-full px-4 py-2 rounded-lg text-sm font-medium border border-line-strong text-ink-2 transition-colors cursor-pointer hover:bg-surface hover:text-ink-1 disabled:opacity-60 disabled:cursor-not-allowed"
                    : "inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-lg text-sm font-semibold bg-primary text-white transition-colors cursor-pointer hover:bg-primaryhover active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"}
            >
                {pendingSend === false ? <FaSpinner className="animate-spin" /> : <FaRegSave />}
                {pendingSend === false ? 'Guardando…' : isElectronic ? 'Solo guardar' : 'Guardar'}
            </button>
        </div>
    )
}
