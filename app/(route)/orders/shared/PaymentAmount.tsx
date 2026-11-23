"use client";

import { FaPlus } from "react-icons/fa";
import { TextInput } from "@/components";
import { useFormInvoice } from "../context/FormInvoiceContext";
import { usePaymentLines } from "../hooks/usePaymentLines";

// Monto de la forma de pago única: llega con el total (caso común, sin teclear).
// Si se baja, lo que falta se cubre con otra forma de pago (que ya llega con ese resto). Enter = agregar
export const PaymentAmount = () => {

    const { invoice, formErrors, setSingleAmount, setFormErrors } = useFormInvoice();
    const { firstAmount, singleRemaining, startSplit, clampAmount } = usePaymentLines();
    const canAdd = singleRemaining > 0.009;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = clampAmount(e.target.value, invoice.total);
        // Igual al total = vuelve a seguir al total si cambian los productos
        setSingleAmount(value !== '' && Math.abs(Number(value) - invoice.total) < 0.005 ? null : value);
        setFormErrors(prev => ({ ...prev, payments: '' }));
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' && canAdd) {
            e.preventDefault();
            startSplit();
        }
    };

    return (
        <>
            <div onKeyDown={handleKeyDown}>
                <TextInput
                    type="text"
                    inputMode="decimal"
                    label="Monto"
                    name="payment_amount"
                    value={firstAmount}
                    error={formErrors.payments}
                    onChange={handleChange}
                    onBlur={() => firstAmount === '' && setSingleAmount(null)}
                    endAdornment={<span className="text-xs text-ink-3 tabular-nums">de ${invoice.total.toFixed(2)}</span>}
                    endAdornmentPadding="pr-20"
                    required
                />
            </div>
            <div className="flex sm:items-end sm:pb-2 mb-3 sm:mb-0">
                <button
                    type="button"
                    onClick={startSplit}
                    disabled={!canAdd}
                    title={canAdd ? undefined : 'Baja el monto para cobrar el resto con otra forma de pago'}
                    className="inline-flex items-center gap-2 h-[38px] px-3 rounded-lg text-sm font-medium border border-dashed border-line-strong text-primary transition-colors cursor-pointer hover:bg-primary/5 hover:border-primary disabled:text-ink-3 disabled:border-line disabled:hover:bg-transparent disabled:cursor-not-allowed"
                >
                    <FaPlus className="text-xs" />
                    Agregar forma de pago
                    {canAdd && <span className="tabular-nums font-semibold">· resta ${singleRemaining.toFixed(2)}</span>}
                </button>
            </div>
        </>
    );
};
