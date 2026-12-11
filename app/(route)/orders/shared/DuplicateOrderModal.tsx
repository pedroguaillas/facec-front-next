"use client";

import { useState } from "react";
import { FaRegCopy, FaSpinner } from "react-icons/fa6";
import { Modal } from "@/components";
import { ORDER_SERIE_PREFIX } from "@/constants";
import type { OrderProps } from "@/types/order";

interface Props {
    order: OrderProps;
    onClose: () => void;
    onConfirm: () => Promise<void>;
}

const voucherName: Record<string, string> = {
    [ORDER_SERIE_PREFIX.FACTURA]: "factura",
    [ORDER_SERIE_PREFIX.NOTA_VENTA]: "nota de venta",
    [ORDER_SERIE_PREFIX.PROFORMA]: "proforma",
};

// Confirmación de "Duplicar": no es destructivo (tono neutro, sin rojo), pero crea un
// comprobante con secuencial nuevo. Se muestra qué se va a copiar para que el usuario
// verifique que eligió la fila correcta antes de confirmar.
export const DuplicateOrderModal = ({ order, onClose, onConfirm }: Props) => {
    const [loading, setLoading] = useState(false);
    const prefix = order.atts.serie?.trim().split(" ")[0] ?? "";
    const name = voucherName[prefix] ?? "venta";
    const today = new Date().toLocaleDateString("es-EC", { day: "2-digit", month: "2-digit", year: "numeric" });

    const confirm = async () => {
        setLoading(true);
        try {
            await onConfirm();
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            isOpen
            modalSize="sm"
            title={`¿Duplicar esta ${name}?`}
            subtitle={order.atts.serie}
            onClose={loading ? () => undefined : onClose}
            footer={
                <div className="flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="px-4 py-2 rounded-lg text-sm font-medium border border-line-strong bg-surface text-ink-2 hover:bg-surface-sunken hover:text-ink-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={confirm}
                        disabled={loading}
                        autoFocus
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-primary text-white hover:bg-primaryhover cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? <FaSpinner aria-hidden="true" className="animate-spin" /> : <FaRegCopy aria-hidden="true" />}
                        {loading ? "Duplicando…" : "Duplicar"}
                    </button>
                </div>
            }
        >
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-ink-3">Cliente</dt>
                <dd className="text-ink-1 font-medium break-words">{order.customer.name}</dd>
                <dt className="text-ink-3">Total</dt>
                <dd className="text-ink-1 tabular-nums">${Number(order.atts.total).toFixed(2)}</dd>
                <dt className="text-ink-3">Fecha</dt>
                <dd className="text-ink-1 tabular-nums">{today} <span className="text-ink-3">(hoy)</span></dd>
            </dl>
            <p className="mt-4 text-sm text-ink-3">
                Se crea con un secuencial nuevo, en estado <span className="font-medium text-ink-2">CREADO</span>. No se envía al SRI: la revisas y la procesas tú.
            </p>
        </Modal>
    );
};
