"use client";

import { useParams } from "next/navigation";
import { nanoid } from "nanoid";
import { useFormInvoice } from "../context/FormInvoiceContext";
import { usePlan } from "@/lib/hooks/usePlan";
import { DEFAULT_CREDIT_TERM_DAYS, ORDER_VOUCHER_TYPE_SLUG } from "@/constants";
import { addDaysToDate } from "@/helpers/dateHelper";
import { OrderCreateProps, OrderPaymentLine } from "@/types/order";

// Códigos SRI Tabla 24
export const PAY_METHOD_CASH = 1;
export const PAY_METHOD_FINANCIAL_SYSTEM = 20;
// Desde este monto el pago no puede ser en efectivo (bancarización)
const CASH_LIMIT = 500;
const TOLERANCE = 0.01;

export type PaymentLineErrors = Record<string, Partial<Record<keyof OrderPaymentLine, string>>>;

export const round2 = (value: number) => Math.round(value * 100) / 100;
export const lineAmount = (line: Pick<OrderPaymentLine, 'amount'>) => {
    const amount = Number(line.amount);
    return Number.isFinite(amount) ? amount : 0;
};
export const sumLines = (lines: Pick<OrderPaymentLine, 'amount'>[]) => round2(lines.reduce((sum, line) => sum + lineAmount(line), 0));

// Con plan Financiero y sin selector SRI (nota de venta), la forma de pago sale del origen: caja = efectivo
export const derivePayMethod = (line: OrderPaymentLine) =>
    line.payment_type === 'CONTADO' && line.source_type === 'cash_register_session' ? PAY_METHOD_CASH : PAY_METHOD_FINANCIAL_SYSTEM;

// Valida las líneas antes de enviar. Devuelve errores por línea (id) y el general de `payments`
export const validatePaymentLines = (lines: OrderPaymentLine[], total: number, withSource: boolean) => {
    const lineErrors: PaymentLineErrors = {};
    const setError = (id: string, field: keyof OrderPaymentLine, message: string) => {
        lineErrors[id] = { ...lineErrors[id], [field]: message };
    };

    lines.forEach(line => {
        const amount = lineAmount(line);
        if (line.amount === '' || amount <= 0) setError(line.id, 'amount', 'Ingrese un monto mayor a 0');
        if (line.pay_method === PAY_METHOD_CASH && amount >= CASH_LIMIT) setError(line.id, 'pay_method', `Desde $${CASH_LIMIT} no puede ser en efectivo`);
        if (withSource && line.payment_type === 'CONTADO' && (!line.source_type || !line.source_id)) setError(line.id, 'source_id', 'Seleccione una cuenta bancaria o caja');
    });

    const diff = round2(total - sumLines(lines));
    const general = Math.abs(diff) > TOLERANCE
        ? `La suma de las formas de pago debe ser igual al total ($${total.toFixed(2)}): ${diff > 0 ? 'falta' : 'sobra'} $${Math.abs(diff).toFixed(2)}`
        : undefined;

    return { lineErrors, general };
};

// Campos de la venta para enviar con `payments` (sin origen de nivel venta)
export const buildPaymentsPayload = (lines: OrderPaymentLine[], withSource: boolean, isFactura: boolean) => {
    const hasCredit = lines.some(line => line.payment_type === 'CREDITO');
    return {
        payment_type: (hasCredit ? 'CREDITO' : 'CONTADO') as OrderCreateProps['payment_type'],
        payments: lines.map(line => {
            const withLineSource = withSource && line.payment_type === 'CONTADO';
            const isBank = withLineSource && line.source_type === 'bank_account';
            return {
                pay_method: withSource && !isFactura ? derivePayMethod(line) : line.pay_method,
                payment_type: line.payment_type,
                amount: round2(lineAmount(line)),
                ...(withLineSource && { source_type: line.source_type, source_id: line.source_id }),
                ...(isBank && line.receipt_id && { receipt_id: line.receipt_id }),
                ...(isBank && line.receipt_number?.trim() && { receipt_number: line.receipt_number.trim() }),
            };
        }),
    };
};

// Forma de pago SRI a nivel venta: el backend usa la de la primera línea
export const mainPayMethod = (lines: OrderPaymentLine[]) => lines[0]?.pay_method ?? PAY_METHOD_FINANCIAL_SYSTEM;

export const usePaymentLines = () => {

    const { invoice, voucherTypes, payments, singleAmount, setInvoice, setPayments, setErrorPayments, setFormErrors, setSingleAmount } = useFormInvoice();
    const { canUseFinance } = usePlan();
    const params = useParams();

    const slug = voucherTypes.find((vt) => vt.id === Number(invoice.voucher_type_id))?.slug;
    const isFactura = slug === ORDER_VOUCHER_TYPE_SLUG.FACTURA;
    // Varias formas de pago: solo al crear factura o nota de venta (la nota de venta sin plan Financiero no pide pago)
    const canSplit = !params?.id
        && invoice.payment_type !== 'ANTICIPO'
        && (isFactura || (canUseFinance && slug === ORDER_VOUCHER_TYPE_SLUG.NOTA_VENTA));
    const isSplit = canSplit && payments.length > 0;

    const newLine = (amount: number | string = ''): OrderPaymentLine => ({
        id: nanoid(),
        pay_method: canUseFinance ? PAY_METHOD_FINANCIAL_SYSTEM : invoice.pay_method,
        payment_type: 'CONTADO',
        amount,
    });

    const clearErrors = () => {
        setErrorPayments({});
        setFormErrors(prev => ({ ...prev, payments: '' }));
    };

    // Monto de la forma de pago única (sigue al total mientras no se cambie) y lo que falta cubrir
    // Si el total baja por debajo del monto escrito, vuelve a cubrir el total
    const firstAmount = singleAmount === null || (singleAmount !== '' && Number(singleAmount) >= invoice.total)
        ? invoice.total.toFixed(2)
        : singleAmount;
    const singleRemaining = round2(invoice.total - lineAmount({ amount: firstAmount }));

    // Pasa de una forma de pago a varias: la primera es la actual con su monto; la nueva lleva lo que falta
    const startSplit = () => {
        const first: OrderPaymentLine = {
            ...newLine(firstAmount),
            payment_type: invoice.payment_type === 'CREDITO' ? 'CREDITO' : 'CONTADO',
            source_type: invoice.source_type,
            source_id: invoice.source_id,
            receipt: invoice.receipt ?? null,
            receipt_number: invoice.receipt_number,
        };
        // Con plan Financiero la forma de pago única se deducía del origen (ver ButtonSubmit)
        first.pay_method = canUseFinance ? derivePayMethod(first) : invoice.pay_method;
        setPayments([first, newLine(singleRemaining > 0 ? singleRemaining.toFixed(2) : '')]);
        setSingleAmount(null);
        clearErrors();
    };

    // Lo que falta por cubrir con las líneas actuales
    const linesRemaining = round2(invoice.total - sumLines(payments));

    const addLine = () => {
        if (linesRemaining <= 0) return;
        setPayments(prev => [...prev, newLine(linesRemaining.toFixed(2))]);
    };

    // Ningún monto puede pasar del total: se limita a lo que queda libre
    const clampAmount = (raw: string, max: number) => {
        if (raw === '' || !(Number(raw) > max)) return raw;
        return Math.max(0, round2(max)).toFixed(2);
    };

    const updateLine = (id: string, changes: Partial<OrderPaymentLine>) => {
        setPayments(prev => prev.map(line => line.id === id ? { ...line, ...changes } : line));
        setErrorPayments(prev => {
            if (!prev[id]) return prev;
            const lineErrors = { ...prev[id] };
            (Object.keys(changes) as (keyof OrderPaymentLine)[]).forEach(key => delete lineErrors[key]);
            if (changes.source_type) delete lineErrors.source_type;
            return { ...prev, [id]: lineErrors };
        });
        setFormErrors(prev => ({ ...prev, payments: '' }));
        // Crédito necesita plazo a nivel venta
        if (changes.payment_type === 'CREDITO') {
            setInvoice(prev => prev.due_date ? prev : { ...prev, due_date: addDaysToDate(prev.date, DEFAULT_CREDIT_TERM_DAYS) });
        }
    };

    // Al quedar una sola línea se vuelve a la forma de pago única con sus datos
    const removeLine = (id: string) => {
        const rest = payments.filter(line => line.id !== id);
        if (rest.length > 1) {
            setPayments(rest);
            setErrorPayments(prev => { const next = { ...prev }; delete next[id]; return next; });
            return;
        }
        const [last] = rest;
        if (last) {
            setInvoice(prev => ({
                ...prev,
                pay_method: last.pay_method,
                payment_type: last.payment_type,
                source_type: last.payment_type === 'CONTADO' ? last.source_type : undefined,
                source_id: last.payment_type === 'CONTADO' ? last.source_id : undefined,
                receipt: last.receipt ?? null,
                receipt_number: last.receipt_number,
                due_date: last.payment_type === 'CREDITO' ? prev.due_date : undefined,
            }));
        }
        setPayments([]);
        // La forma de pago que queda vuelve a cubrir el total
        setSingleAmount(null);
        clearErrors();
    };

    return { canSplit, isSplit, isFactura, canUseFinance, firstAmount, singleRemaining, linesRemaining, startSplit, addLine, updateLine, removeLine, clampAmount };
};
