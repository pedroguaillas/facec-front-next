"use client";

import { useFormInvoice } from "../context/FormInvoiceContext";

const SOURCE_LABEL = { bank_account: 'Banco', cash_register_session: 'Caja' } as const;

// Formas de pago registradas de la venta (al editar no se cambian)
export const OrderPaymentsSummary = () => {

    const { orderPayments, payMethods, invoice, formErrors } = useFormInvoice();
    const payMethodLabel = (code: number) => payMethods.find(pay => Number(pay.code) === Number(code))?.description ?? `Código ${code}`;

    return (
        <div className="col-span-full">
            <p className="text-sm font-medium text-ink-2 mb-2">Formas de pago</p>
            <ul className="divide-y divide-line rounded-lg border border-line text-sm">
                {orderPayments.map(payment => (
                    <li key={payment.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                        <span className="min-w-0">
                            <span className="text-ink-1">{payMethodLabel(payment.pay_method)}</span>
                            <span className="text-ink-3"> · {payment.payment_type === 'CREDITO' ? 'Crédito' : 'Contado'}</span>
                            {payment.source_type && <span className="text-ink-3"> · {SOURCE_LABEL[payment.source_type]}</span>}
                        </span>
                        <span className="font-medium tabular-nums text-ink-1">${Number(payment.amount).toFixed(2)}</span>
                    </li>
                ))}
            </ul>
            {invoice.payment_type === 'CREDITO' && invoice.due_date && (
                <p className="text-xs text-ink-3 mt-2">Plazo: {invoice.due_date}</p>
            )}
            <p className="text-xs text-ink-3 mt-1">Las formas de pago no se editan: el total de la venta no puede cambiar.</p>
            {formErrors.total && <p className="mt-2 text-sm text-danger" role="alert">{formErrors.total}</p>}
        </div>
    );
};
