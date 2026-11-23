"use client";

import { FaPlus, FaTrash } from "react-icons/fa";
import { PaymentReceiptInput, SelectOption, SelectPaymentSource, TextInput } from "@/components";
import { paymentTypeOptions } from "@/constants";
import { getDate } from "@/helpers/dateHelper";
import { MovementSourceType } from "@/types";
import { OrderPaymentLine } from "@/types/order";
import { useFormInvoice } from "../context/FormInvoiceContext";
import { PAY_METHOD_CASH, PAY_METHOD_FINANCIAL_SYSTEM, round2, sumLines, usePaymentLines } from "../hooks/usePaymentLines";

// Varias formas de pago en la venta (solo al crear): forma SRI, contado/crédito, monto y caja/banco
export const PaymentLines = () => {

    const { invoice, payments, errorPayments, formErrors, payMethods, setInvoice, setFormErrors } = useFormInvoice();
    const { isFactura, canUseFinance, linesRemaining, addLine, updateLine, removeLine, clampAmount } = usePaymentLines();

    const payMethodOptions = payMethods.map(pay => ({ value: pay.code, label: pay.description }));
    // Sin plan Financiero todo es contado
    const typeOptions = paymentTypeOptions.filter(option => option.value === 'CONTADO' || (canUseFinance && option.value === 'CREDITO'));
    // Selector SRI solo en factura; en nota de venta con plan Financiero se deduce del origen
    const showPayMethod = isFactura;

    const diff = round2(invoice.total - sumLines(payments));
    const hasCredit = payments.some(line => line.payment_type === 'CREDITO');

    const handleSource = (line: OrderPaymentLine, source_type: MovementSourceType, source_id: number) => {
        // Caja = efectivo; banco no puede ser efectivo
        const pay_method = source_type === 'cash_register_session' && line.pay_method === PAY_METHOD_FINANCIAL_SYSTEM ? PAY_METHOD_CASH
            : source_type === 'bank_account' && line.pay_method === PAY_METHOD_CASH ? PAY_METHOD_FINANCIAL_SYSTEM
                : line.pay_method;
        updateLine(line.id, {
            source_type, source_id, pay_method,
            ...(source_type !== 'bank_account' && { receipt: null, receipt_number: undefined }),
        });
    };

    return (
        <div className="col-span-full flex flex-col gap-3">
            {payments.map((line, index) => {
                const errors = errorPayments[line.id] ?? {};
                const isContado = line.payment_type === 'CONTADO';
                return (
                    <div key={line.id} className="rounded-lg border border-line p-3">
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-medium text-ink-3">Forma de pago {index + 1}</span>
                            <button
                                type="button"
                                onClick={() => removeLine(line.id)}
                                aria-label={`Quitar forma de pago ${index + 1}`}
                                className="p-1.5 rounded-md text-ink-3 hover:text-danger hover:bg-surface-hover cursor-pointer"
                            >
                                <FaTrash className="text-xs" />
                            </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                            {showPayMethod && (
                                <SelectOption
                                    label="Forma de pago SRI"
                                    name={`payments.${index}.pay_method`}
                                    options={payMethodOptions}
                                    selectedValue={line.pay_method}
                                    error={errors.pay_method}
                                    handleSelect={(e) => updateLine(line.id, { pay_method: Number(e.target.value) })}
                                />
                            )}
                            {canUseFinance && (
                                <SelectOption
                                    label="Condición"
                                    name={`payments.${index}.payment_type`}
                                    options={typeOptions}
                                    selectedValue={line.payment_type}
                                    error={errors.payment_type}
                                    handleSelect={(e) => updateLine(line.id, {
                                        payment_type: e.target.value as OrderPaymentLine['payment_type'],
                                        source_type: undefined, source_id: undefined, receipt: null, receipt_number: undefined,
                                    })}
                                    required
                                />
                            )}
                            <TextInput
                                type="text"
                                inputMode="decimal"
                                label="Monto"
                                name={`payments.${index}.amount`}
                                value={String(line.amount)}
                                error={errors.amount}
                                // Cada monto llega hasta lo que dejan libre las demás líneas
                                onChange={(e) => updateLine(line.id, { amount: clampAmount(e.target.value, invoice.total - sumLines(payments.filter(other => other.id !== line.id))) })}
                                required
                            />
                            {canUseFinance && isContado && (
                                <SelectPaymentSource
                                    sourceType={line.source_type ?? ''}
                                    sourceId={line.source_id ?? ''}
                                    error={errors.source_type || errors.source_id}
                                    onChange={(type, id) => handleSource(line, type, id)}
                                />
                            )}
                            {canUseFinance && isContado && line.source_type === 'bank_account' && (
                                <div className="col-span-full">
                                    <PaymentReceiptInput
                                        number={line.receipt_number ?? ''}
                                        numberError={errors.receipt_number}
                                        onNumberChange={(receipt_number) => updateLine(line.id, { receipt_number })}
                                        file={line.receipt ?? null}
                                        error={errors.receipt || errors.receipt_id}
                                        onChange={(receipt) => updateLine(line.id, { receipt, receipt_id: undefined })}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}

            <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={addLine}
                    disabled={linesRemaining <= 0.009}
                    title={linesRemaining > 0.009 ? undefined : 'Baja un monto para cobrar el resto con otra forma de pago'}
                    className="inline-flex items-center gap-2 h-[38px] px-3 rounded-lg text-sm font-medium border border-dashed border-line-strong text-primary transition-colors cursor-pointer hover:bg-primary/5 hover:border-primary disabled:text-ink-3 disabled:border-line disabled:hover:bg-transparent disabled:cursor-not-allowed"
                >
                    <FaPlus className="text-xs" /> Agregar forma de pago
                    {linesRemaining > 0.009 && <span className="tabular-nums font-semibold">· resta ${linesRemaining.toFixed(2)}</span>}
                </button>
                <span className={`text-sm font-medium ${Math.abs(diff) > 0.01 ? 'text-danger' : 'text-success'}`}>
                    {Math.abs(diff) <= 0.01
                        ? `Cuadra con el total ($${invoice.total.toFixed(2)})`
                        : `${diff > 0 ? 'Falta' : 'Sobra'} $${Math.abs(diff).toFixed(2)} de $${invoice.total.toFixed(2)}`}
                </span>
            </div>
            {formErrors.payments && <p className="text-sm text-danger">{formErrors.payments}</p>}

            {hasCredit && (
                <div className="sm:max-w-[calc(50%-0.5rem)]">
                    <TextInput
                        type="date"
                        label="Plazo (parte a crédito)"
                        name="due_date"
                        value={invoice.due_date ?? ''}
                        error={formErrors.due_date}
                        onChange={(e) => {
                            setInvoice(prev => ({ ...prev, due_date: e.target.value }));
                            setFormErrors(prev => ({ ...prev, due_date: '' }));
                        }}
                        min={getDate()}
                        required
                    />
                </div>
            )}
        </div>
    );
};
