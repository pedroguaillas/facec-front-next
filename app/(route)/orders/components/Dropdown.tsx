import type { IconType } from "react-icons";
import {
    FaBan,
    FaCircleCheck,
    FaCloudArrowUp,
    FaEllipsisVertical,
    FaFileCode,
    FaFileInvoice,
    FaHandHoldingDollar,
    FaPrint,
    FaRegEnvelope,
    FaRegCopy,
    FaRegFilePdf,
    FaRepeat,
    FaShareNodes,
} from "react-icons/fa6";
import { downloadXml } from "@/services/downloadXmlServices";
import { canShareFiles, sharePdf } from "@/services/sharePdfService";
import { useInvoices } from "../context/InvoicesContext";
import useAxiosAuth from "@/lib/hooks/useAxiosAuth"; // ⚠️ Verifica que el path sea correcto
import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { OrderProps } from "@/types/order";
import { PDFViewer } from "@/components";
import { AxiosError, AxiosInstance } from "axios";
import { LaravelErrorResponse } from "@/types";
import { useToast } from "@/context/ToastContext";
import { ORDER_SERIE_PREFIX } from "@/constants";
import { RegisterPaymentModal } from "../shared/RegisterPaymentModal";
import { orderPending } from "../helpers/orderPending";
import { usePlan } from "@/lib/hooks/usePlan";
import { useRouter } from "next/navigation";
import { duplicateOrder } from "../services/invoiceServices";
import { DuplicateOrderModal } from "../shared/DuplicateOrderModal";

type MenuGroup = "primary" | "secondary" | "danger";

interface MenuOption {
    label: string;
    icon: IconType;
    onClick: () => void;
    disabled?: boolean;
    title?: string;
    group?: MenuGroup; // por defecto "primary"
}

const optionTone: Record<MenuGroup, string> = {
    primary: "text-ink-2 hover:bg-surface-sunken hover:text-ink-1",
    secondary: "text-ink-3 hover:bg-surface-sunken hover:text-ink-1",
    danger: "text-sri-fail hover:bg-sri-fail-soft",
};

interface Props {
    isOpen: boolean;
    index: number;
    order: OrderProps;
    only?: boolean;
    setIsOpen: (index: number | null) => void;
}

const renderSwitch: Record<string, string> = {
    CREADO: "Procesar",
    FIRMADO: "Enviar y procesar",
    ENVIADO: "Autorizar",
    RECIBIDA: "Autorizar",
    EN_PROCESO: "Autorizar",
    DEVUELTA: "Volver a procesar",
    AUTORIZADO: "Anular",
    NO_AUTORIZADO: "Volver a procesar",
};

// 🔹 Función genérica para llamadas a la API
const handleApiCall = async (
    endpoint: string,
    id: number,
    axiosAuth: AxiosInstance,
    fetchInvoices: () => void,
    alertMessage?: string,
    onError?: (message: string) => void,
): Promise<void> => {
    try {
        const response = await axiosAuth.get(`orders/${id}/${endpoint}`);
        if (response.status >= 200) {
            fetchInvoices();
        } else if (alertMessage) {
            alert(alertMessage);
        }
    } catch (error) {
        console.error(error);
        // Ej. convertir proforma con inventario y sin stock: 422 con errors.products
        const data = (error as AxiosError<LaravelErrorResponse>).response?.data;
        const message = data?.errors?.products?.[0] ?? data?.message;
        if (onError && message) onError(message);
    }
};

export const Dropdown = ({ isOpen, index, order, only, setIsOpen }: Props) => {
    const dropdownRef = useRef<HTMLDivElement>(null);
    const axiosAuth = useAxiosAuth(); // ✅ Usa el hook dentro del componente
    const { fetchInvoices } = useInvoices();
    const { data: session } = useSession();
    const [pdf, setPdf] = useState<{ route: string; name: string } | null>(null);
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
    const { canEmit } = usePlan();
    const router = useRouter();
    const { toast } = useToast();

    // La lista (GET orders) no manda voucher_type por fila; el tipo se lee del
    // prefijo que el backend ya arma en `serie` (ej. "FAC 001-001-000000001").
    // Factura y Nota de Crédito son comprobantes electrónicos (van al SRI):
    // solo esos llevan Procesar/Descargar Xml. Nota de Venta y Proforma no.
    const seriePrefix = order.atts.serie?.trim().split(" ")[0] ?? "";
    const isElectronicVoucher = seriePrefix === ORDER_SERIE_PREFIX.FACTURA || seriePrefix === ORDER_SERIE_PREFIX.NOTA_CREDITO;
    const isProforma = seriePrefix === ORDER_SERIE_PREFIX.PROFORMA;

    // 🔹 Función para obtener las opciones del menú.
    // Grupos (separados por una línea): "primary" = uso diario, "secondary" = poco
    // frecuente, "danger" = destructivo, siempre al final para evitar clics por error.
    const getOptions = () => {
        const options: MenuOption[] = [{ label: "Ver Pdf", icon: FaRegFilePdf, onClick: showOrderPdf }];

        const state = order.atts.state.replace(" ", "_");
        const isAuthorized = state === "AUTORIZADO";

        // Procesar/Autorizar según estado (Anular va aparte, en el grupo destructivo).
        // Con plan vencido no se procesa/envía al SRI.
        if (isElectronicVoucher && state !== "ANULADO" && !isAuthorized && canEmit) {
            options.push({
                label: renderSwitch[state],
                icon: FaCloudArrowUp,
                onClick: () => handleApiCall("process", order.id, axiosAuth, fetchInvoices),
            });
        }

        if (session?.user.permissions.printf) {
            options.push({ label: "Imprimir", icon: FaPrint, onClick: printfPdf });
        }
        // Antes de Enviar correo: es la opción más usada
        if (canShareFiles()) {
            options.push({
                label: "Compartir",
                icon: FaShareNodes,
                onClick: () =>
                    sharePdf(`orders/${order.id}/pdf`, axiosAuth, order.atts.serie),
            });
        }

        // Sin correo del cliente (ej. Consumidor Final) no hay a quién enviar
        if (order.customer.email?.trim()) {
            options.push({ label: "Enviar correo", icon: FaRegEnvelope, onClick: sendMail });
        }

        // Ya convertida: no se vuelve a facturar (evita facturas duplicadas)
        const convertedInvoice = order.atts.converted_invoice;
        if (isProforma && convertedInvoice) {
            options.push({
                label: "Ya convertida en factura",
                icon: FaCircleCheck,
                disabled: true,
                title: `Factura ${convertedInvoice.serie}`,
                onClick: () => undefined,
            });
        } else if (isProforma && canEmit) {
            options.push({
                label: "Convertir en Factura",
                icon: FaFileInvoice,
                onClick: () => handleApiCall("convert-to-invoice", order.id, axiosAuth, fetchInvoices, undefined, (message) => toast(message, 'error')),
            });
        }

        // Abonos sobre cartera existente: permitidos con cualquier plan (incluso vencido)
        // Pendiente = total − cobrado − retención
        // Con saldo por cobrar (crédito, o anticipo que no alcanzó); la anulada no se cobra
        if (order.atts.state !== "ANULADO" && orderPending(order) > 0) {
            options.push({ label: "Registrar pago", icon: FaHandHoldingDollar, onClick: async () => setIsPaymentModalOpen(true) });
        }

        // ── Poco frecuentes ──

        // Copia en estado CREADO para revisar y procesar; N/C no (referencia a otra factura)
        if (seriePrefix !== ORDER_SERIE_PREFIX.NOTA_CREDITO && canEmit) {
            options.push({
                label: "Duplicar",
                icon: FaRegCopy,
                group: "secondary",
                onClick: () => setIsDuplicateOpen(true), // confirma antes: evita copias por clic accidental
            });
        }

        // Plantilla que se emite sola cada período, precargada con esta factura
        if (seriePrefix === ORDER_SERIE_PREFIX.FACTURA && canEmit) {
            options.push({
                label: "Hacer recurrente",
                icon: FaRepeat,
                group: "secondary",
                onClick: async () => router.push(`/recurring-invoices/create?from_order=${order.id}`),
            });
        }

        if (isElectronicVoucher) {
            options.push({
                label: "Descargar Xml",
                icon: FaFileCode,
                group: "secondary",
                onClick: () =>
                    downloadXml(`orders/${order.id}/xml`, axiosAuth, order.atts.serie),
            });
        }

        // ── Destructivo ── Anular se permite incluso con plan vencido
        if (isElectronicVoucher && isAuthorized) {
            options.push({
                label: "Anular",
                icon: FaBan,
                group: "danger",
                onClick: async () => {
                    if (!confirm(`¿Anular ${order.atts.serie}? Primero debe estar anulado en el SRI.`)) return;
                    await handleApiCall(
                        "cancel",
                        order.id,
                        axiosAuth,
                        fetchInvoices,
                        "Para anular el comprobante en este sistema, primero debe anularlo en el SRI",
                    );
                },
            });
        }

        return options;
    };

    const duplicate = async () => {
        const { data, error, errors } = await duplicateOrder(axiosAuth, order.id);
        if (data?.id) {
            setIsDuplicateOpen(false);
            toast(`Copia de ${order.atts.serie} creada. Revísala y procésala.`, "success");
            router.push(`/orders/${data.id}`);
            return;
        }
        toast(error ?? Object.values(errors ?? {})[0] ?? "No se pudo duplicar", "error");
    };

    const showOrderPdf = async () => {
        setPdf({
            route: `orders/${order.id}/pdf`,
            name: order.atts.serie,
        });
    };

    const sendMail = async () => {
        if (order.atts.state !== "AUTORIZADO") {
            alert("La factura debe estar AUTORIZADO para enviar");
            return;
        }
        if (order.customer.email === null) {
            alert("Agregue el CORREO ELECTRÓNICO del cliente para enviar");
            return;
        }
        try {
            const response = await axiosAuth.get(`orders/${order.id}/mail`);
            if (response.status >= 200) {
                fetchInvoices();
            }
        } catch (error) {
            console.log(error);
        }
    };

    const printfPdf = async () => {
        setPdf({ route: `orders/${order.id}/printf`, name: `Impresión ${order.atts.serie}` });
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(null);
            }
        };
        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isOpen, setIsOpen]);

    return (
        <>
            <div ref={dropdownRef} className="relative inline-block min-w-[40px]">
                {/* Dropdown Button */}
                <button
                    type="button"
                    onClick={() => setIsOpen(index)}
                    aria-label="Acciones"
                    aria-expanded={isOpen}
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-md text-ink-3 transition-colors cursor-pointer hover:bg-surface-sunken hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-brand-ink ${isOpen ? 'bg-surface-sunken text-ink-1' : ''}`}
                >
                    <FaEllipsisVertical aria-hidden="true" />
                </button>

                {/* Dropdown Menu */}
                {isOpen && (
                    <div
                        className={`absolute origin-top-right right-9 z-1 w-52 bg-surface border border-line rounded-lg shadow-lg
                ${only ? "-mt-20" : "-mt-4"}`}
                    >
                        <div className="py-1">
                            {getOptions().map((option, indexOption, all) => {
                                const group = option.group ?? "primary";
                                const prevGroup = indexOption > 0 ? all[indexOption - 1].group ?? "primary" : group;
                                return (
                                    <div key={indexOption}>
                                        {group !== prevGroup && <div role="separator" className="my-1 border-t border-line" />}
                                        <button
                                            type="button"
                                            disabled={option.disabled}
                                            title={option.title}
                                            onClick={() => {
                                                setIsOpen(index); // Close dropdown after selection
                                                option.onClick();
                                            }}
                                            className={`flex w-full items-start gap-2.5 px-3 py-2 text-sm text-left cursor-pointer disabled:cursor-not-allowed disabled:text-ink-4 disabled:hover:bg-transparent ${optionTone[group]}`}
                                        >
                                            <option.icon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 opacity-80" />
                                            <span className="min-w-0">
                                                {option.label}
                                                {option.disabled && option.title && <span className="block text-xs text-ink-3 tabular-nums break-all">{option.title}</span>}
                                            </span>
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
            {pdf && <PDFViewer pdf={pdf} />}
            {isDuplicateOpen && (
                <DuplicateOrderModal order={order} onClose={() => setIsDuplicateOpen(false)} onConfirm={duplicate} />
            )}
            {isPaymentModalOpen && (
                <RegisterPaymentModal
                    orderId={order.id}
                    onClose={() => setIsPaymentModalOpen(false)}
                    onSaved={() => {
                        setIsPaymentModalOpen(false);
                        fetchInvoices();
                    }}
                />
            )}
        </>
    );
};
