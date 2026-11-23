"use client";

import { useRef, useState } from "react";
import { FaFileCode, FaKeyboard, FaSpinner } from "react-icons/fa";
import { Dialog } from "@/components";
import { ORDER_VOUCHER_TYPE_SLUG } from "@/constants";
import { useToast } from "@/context/ToastContext";
import useAxiosAuth from "@/lib/hooks/useAxiosAuth";
import { useFormInvoice } from "../context/FormInvoiceContext";
import { deleteOrderRetention, importOrderRetention } from "../services/retentionServices";
import { FormSection } from "./FormSection";
import { RetentionManualModal } from "./RetentionManualModal";

const MAX_XML_SIZE = 1024 * 1024;
const TAX_LABEL: Record<number, string> = { 1: 'Renta', 2: 'IVA' };
const money = (value: number | string) => `$${Number(value).toFixed(2)}`;

// Retención que emite el cliente sobre la factura: se registra después de la venta (importando su XML o a mano).
// No cambia el XML de la factura; en venta a crédito/anticipo se abona en cartera
export const CustomerRetention = () => {

    const axiosAuth = useAxiosAuth();
    const { toast } = useToast();
    const { invoice, voucherTypes, retention, setRetention } = useFormInvoice();
    const inputRef = useRef<HTMLInputElement>(null);
    const [importing, setImporting] = useState(false);
    const [manualOpen, setManualOpen] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const isFactura = voucherTypes.find((vt) => vt.id === Number(invoice.voucher_type_id))?.slug === ORDER_VOUCHER_TYPE_SLUG.FACTURA;
    if (!invoice.id || !isFactura || invoice.state === 'ANULADO') return null;
    const orderId = invoice.id;

    const handleXml = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const input = e.target;
        const file = input.files?.[0];
        // Permite volver a elegir el mismo archivo
        input.value = '';
        if (!file) return;
        if (!file.name.toLowerCase().endsWith('.xml')) {
            toast('Elija el archivo .xml de la retención', 'error');
            return;
        }
        if (file.size > MAX_XML_SIZE) {
            toast('El XML no puede pesar más de 1 MB', 'error');
            return;
        }
        setImporting(true);
        const { data, error, errors } = await importOrderRetention(axiosAuth, orderId, file);
        setImporting(false);
        if (data?.retention) {
            setRetention(data.retention);
            toast('Retención importada');
            return;
        }
        toast(errors?.xml ?? (errors && Object.values(errors)[0]) ?? error ?? 'No se pudo importar la retención', 'error');
    };

    const handleDelete = async (accept: boolean) => {
        setConfirmDelete(false);
        if (!accept) return;
        setDeleting(true);
        const { data, error } = await deleteOrderRetention(axiosAuth, orderId);
        setDeleting(false);
        if (data) {
            setRetention(null);
            toast('Retención eliminada');
            return;
        }
        toast(error ?? 'No se pudo eliminar la retención', 'error');
    };

    return (
        <FormSection title="Retención del cliente">
            {retention ? (
                <div className="flex flex-col gap-3 text-sm">
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2">
                        <div><dt className="text-xs text-ink-3">Serie</dt><dd className="tabular-nums text-ink-1">{retention.serie}</dd></div>
                        <div><dt className="text-xs text-ink-3">Fecha</dt><dd className="tabular-nums text-ink-1">{retention.date}</dd></div>
                        <div className="min-w-0"><dt className="text-xs text-ink-3">Autorización</dt><dd className="tabular-nums text-ink-1 break-all">{retention.authorization}</dd></div>
                    </dl>

                    <div className="overflow-x-auto rounded-lg border border-line">
                        <table className="w-full text-sm">
                            <thead className="text-xs text-ink-3 bg-surface">
                                <tr>
                                    <th className="px-3 py-2 text-left font-medium">Impuesto</th>
                                    <th className="px-3 py-2 text-left font-medium">Código</th>
                                    <th className="px-3 py-2 text-right font-medium">Base</th>
                                    <th className="px-3 py-2 text-right font-medium">%</th>
                                    <th className="px-3 py-2 text-right font-medium">Retenido</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {retention.items.map((item, index) => (
                                    <tr key={index}>
                                        <td className="px-3 py-2">{TAX_LABEL[Number(item.code)] ?? item.code}</td>
                                        <td className="px-3 py-2 tabular-nums">{item.tax_code}</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{money(item.base)}</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{Number(item.porcentage)}%</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{money(item.value)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-1">
                            <div><dt className="text-xs text-ink-3">Renta</dt><dd className="tabular-nums">{money(retention.renta)}</dd></div>
                            <div><dt className="text-xs text-ink-3">IVA</dt><dd className="tabular-nums">{money(retention.iva)}</dd></div>
                            <div><dt className="text-xs text-ink-3">Total retenido</dt><dd className="tabular-nums font-semibold">{money(retention.total)}</dd></div>
                            <div><dt className="text-xs text-ink-3">Saldo pendiente</dt><dd className="tabular-nums font-semibold">{money(retention.pending)}</dd></div>
                        </dl>
                        <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            disabled={deleting}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium border border-danger/40 text-danger hover:bg-danger/10 disabled:opacity-60 cursor-pointer"
                        >
                            {deleting && <FaSpinner className="animate-spin" />} Eliminar retención
                        </button>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => inputRef.current?.click()}
                            disabled={importing}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-white hover:bg-primaryhover disabled:opacity-60 cursor-pointer"
                        >
                            {importing ? <FaSpinner className="animate-spin" /> : <FaFileCode />} {importing ? 'Importando…' : 'Importar XML'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setManualOpen(true)}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-line-strong text-ink-2 hover:bg-surface hover:text-ink-1 cursor-pointer"
                        >
                            <FaKeyboard /> Registrar manual
                        </button>
                        <input ref={inputRef} type="file" accept=".xml,text/xml,application/xml" className="hidden" onChange={handleXml} />
                    </div>
                    <p className="text-xs text-ink-3">
                        Usa el XML autorizado que te envió el cliente o el que descargas del SRI. Si el cliente te paga neto al contado,
                        registra la venta con dos formas de pago: contado por lo recibido y crédito por lo que retendrá; al cargar la retención la factura queda saldada.
                    </p>
                </div>
            )}

            <RetentionManualModal
                isOpen={manualOpen}
                onClose={() => setManualOpen(false)}
                onSaved={(saved) => { setRetention(saved); setManualOpen(false); }}
            />
            <Dialog
                itemId={confirmDelete ? 1 : null}
                title="¿Eliminar la retención?"
                sutTitle="Se revierte el abono en la cartera del cliente."
                confirmation={handleDelete}
            />
        </FormSection>
    );
};
