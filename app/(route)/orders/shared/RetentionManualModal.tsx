"use client";

import { useCallback, useEffect, useState } from "react";
import { nanoid } from "nanoid";
import { FaPlus, FaSpinner, FaTrash } from "react-icons/fa";
import { Modal, TextInput } from "@/components";
import { Autocomplete } from "@/components/selects/autocomplete/Autocomplete";
import { useToast } from "@/context/ToastContext";
import useAxiosAuth from "@/lib/hooks/useAxiosAuth";
import { getDate } from "@/helpers/dateHelper";
import { OrderRetention, TaxInput } from "@/types";
import { getCreateShop } from "../../shops/services/shopsServices";
import { cellInput, cellInputError, cellInputNormal } from "./FormSection";
import { useFormInvoice } from "../context/FormInvoiceContext";
import { storeOrderRetention } from "../services/retentionServices";

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onSaved: (retention: OrderRetention) => void;
}

interface Line {
    id: string;
    code: '' | '1' | '2'; // 1 = renta, 2 = IVA
    tax_code: string;
    tax_name?: string;
    base: string;
    porcentage: string;
    // Concepto con porcentaje variable (null en el catálogo)
    editable_porcentage: boolean;
}

type LineErrors = Record<string, Partial<Record<keyof Line, string>>>;

const MAX_SUGGESTIONS = 30;
// Columnas de las líneas: en móvil 3 columnas (concepto a lo ancho), en pantallas anchas una fila por línea
const LINE_GRID = 'grid grid-cols-3 sm:grid-cols-[7rem_minmax(0,1fr)_6rem_5rem_5rem_2rem] gap-2';
const SERIE_REGEX = /^\d{3}-\d{3}-\d{9}$/;
const AUTHORIZATION_REGEX = /^\d{10,49}$/;

const newLine = (): Line => ({ id: nanoid(), code: '', tax_code: '', base: '', porcentage: '', editable_porcentage: false });
const lineValue = (line: Line) => {
    const value = Number(line.base) * Number(line.porcentage) / 100;
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
};

// Catálogo de conceptos (tabla `taxes`): es el mismo de las retenciones de compras
let taxCatalog: TaxInput[] | null = null;

// Registro manual de la retención del cliente (cuando no tiene el XML)
export const RetentionManualModal = ({ isOpen, onClose, onSaved }: Props) => {

    const axiosAuth = useAxiosAuth();
    const { toast } = useToast();
    const { invoice } = useFormInvoice();
    const [taxInputs, setTaxInputs] = useState<TaxInput[]>(taxCatalog ?? []);
    const [serie, setSerie] = useState('');
    const [date, setDate] = useState(getDate());
    const [authorization, setAuthorization] = useState('');
    const [lines, setLines] = useState<Line[]>([newLine()]);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [lineErrors, setLineErrors] = useState<LineErrors>({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen || taxCatalog) return;
        getCreateShop(axiosAuth).then(({ data }) => {
            if (!data) return;
            taxCatalog = data.taxes;
            setTaxInputs(data.taxes);
        });
    }, [isOpen, axiosAuth]);

    const updateLine = (id: string, changes: Partial<Line>) => {
        setLines(prev => prev.map(line => {
            if (line.id !== id) return line;
            const next = { ...line, ...changes };
            // Al elegir el impuesto se propone la base: renta sobre el subtotal, IVA sobre el IVA de la venta
            if (changes.code && line.code !== changes.code) {
                const ivaTotal = Number(invoice.iva) + Number(invoice.iva5) + Number(invoice.iva8) + Number(invoice.iva15);
                const suggested = changes.code === '1' ? Number(invoice.sub_total) : ivaTotal;
                Object.assign(next, { tax_code: '', tax_name: undefined, porcentage: '', editable_porcentage: false, base: suggested > 0 ? suggested.toFixed(2) : '' });
            }
            return next;
        }));
        setLineErrors(prev => {
            if (!prev[id]) return prev;
            const next = { ...prev[id] };
            (Object.keys(changes) as (keyof Line)[]).forEach(key => delete next[key]);
            return { ...prev, [id]: next };
        });
    };

    const fetchConcepts = useCallback((code: Line['code']) => async (term: string) => {
        const search = term.toLowerCase();
        return taxInputs
            .filter(input => (code === '2' ? input.type === 'iva' : input.type === 'renta')
                && (input.code.includes(search) || input.conception.toLowerCase().includes(search)))
            .slice(0, MAX_SUGGESTIONS);
    }, [taxInputs]);

    const total = lines.reduce((sum, line) => sum + lineValue(line), 0);

    const validate = () => {
        const formErrors: Record<string, string> = {};
        if (!SERIE_REGEX.test(serie)) formErrors.serie = 'Formato: 001-001-000000001';
        if (!date) formErrors.date = 'Ingrese la fecha';
        else if (date < invoice.date) formErrors.date = 'Debe ser igual o posterior a la fecha de la factura';
        if (!AUTHORIZATION_REGEX.test(authorization)) formErrors.authorization = 'Entre 10 y 49 dígitos';
        const itemErrors: LineErrors = {};
        lines.forEach(line => {
            const set = (field: keyof Line, message: string) => { itemErrors[line.id] = { ...itemErrors[line.id], [field]: message }; };
            if (!line.code) set('code', 'Elija el impuesto');
            if (!line.tax_code) set('tax_code', 'Elija el concepto');
            if (!(Number(line.base) > 0)) set('base', 'Base mayor a 0');
            if (line.porcentage === '' || !(Number(line.porcentage) >= 0)) set('porcentage', 'Porcentaje');
        });
        setErrors(formErrors);
        setLineErrors(itemErrors);
        return !Object.keys(formErrors).length && !Object.keys(itemErrors).length;
    };

    const handleSave = async () => {
        if (!invoice.id || !validate()) return;
        setSaving(true);
        const { data, error, errors: serverErrors } = await storeOrderRetention(axiosAuth, invoice.id, {
            serie, date, authorization,
            items: lines.map(line => ({
                code: Number(line.code),
                tax_code: line.tax_code,
                base: Number(line.base),
                porcentage: Number(line.porcentage),
                value: lineValue(line),
            })),
        });
        setSaving(false);
        if (data?.retention) {
            toast('Retención registrada');
            onSaved(data.retention);
            setSerie(''); setAuthorization(''); setLines([newLine()]); setErrors({}); setLineErrors({});
            return;
        }
        if (serverErrors) {
            // Ej. items.0.base: se muestra en su línea
            const byLine: LineErrors = {};
            Object.entries(serverErrors).forEach(([key, message]) => {
                const [root, index, field] = key.split('.');
                const lineId = root === 'items' ? lines[Number(index)]?.id : undefined;
                if (lineId && field) byLine[lineId] = { ...byLine[lineId], [field]: message };
            });
            setErrors(serverErrors);
            setLineErrors(byLine);
            toast(Object.values(serverErrors)[0] ?? 'Revisa los datos de la retención', 'error');
            return;
        }
        toast(error ?? 'No se pudo registrar la retención', 'error');
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Registrar retención"
            subtitle="Datos del comprobante de retención que emitió el cliente"
            modalSize="lg"
            footer={(
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium border border-line-strong text-ink-2 hover:bg-surface cursor-pointer">
                        Cancelar
                    </button>
                    <button type="button" onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-white hover:bg-primaryhover disabled:opacity-60 cursor-pointer">
                        {saving && <FaSpinner className="animate-spin" />} Guardar retención
                    </button>
                </div>
            )}
        >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4">
                <TextInput label="Serie" name="serie" value={serie} placeholder="001-001-000000001" error={errors.serie} onChange={(e) => { setSerie(e.target.value); setErrors(prev => ({ ...prev, serie: '' })); }} required />
                <TextInput type="date" label="Fecha de emisión" name="date" value={date} min={invoice.date} error={errors.date} onChange={(e) => { setDate(e.target.value); setErrors(prev => ({ ...prev, date: '' })); }} required />
                <TextInput label="Autorización" name="authorization" value={authorization} inputMode="numeric" maxLength={49} error={errors.authorization} onChange={(e) => { setAuthorization(e.target.value.replace(/\D/g, '')); setErrors(prev => ({ ...prev, authorization: '' })); }} required />
            </div>

            {/* Encabezado de columnas solo en pantallas anchas; en móvil cada campo lleva su etiqueta */}
            <div className={`${LINE_GRID} hidden sm:grid mt-3 mb-1 text-xs font-medium text-ink-3`}>
                <span>Impuesto</span>
                <span>Concepto</span>
                <span className="text-right">Base</span>
                <span className="text-right">%</span>
                <span className="text-right">Retenido</span>
                <span className="w-8" />
            </div>
            <div className="mt-2 sm:mt-0 flex flex-col gap-3">
                {lines.map((line, index) => {
                    const lineError = lineErrors[line.id] ?? {};
                    return (
                        <div key={line.id} className={`${LINE_GRID} items-start pb-3 border-b border-line last:border-0 sm:pb-0 sm:border-0`}>
                            <select
                                aria-label={`Impuesto línea ${index + 1}`}
                                value={line.code}
                                onChange={(e) => updateLine(line.id, { code: e.target.value as Line['code'] })}
                                className={`${cellInput} ${lineError.code ? cellInputError : cellInputNormal} self-end sm:self-start`}
                            >
                                <option value="">Impuesto</option>
                                <option value="1">Renta</option>
                                <option value="2">IVA</option>
                            </select>
                            <div className="min-w-0 col-span-3 sm:col-span-1 order-first sm:order-none">
                                <Autocomplete<TaxInput>
                                    value={line.tax_code ? `${line.tax_code} ${line.tax_name ?? ''}`.trim() : ''}
                                    placeholder={line.code === '' ? 'Elige el impuesto' : 'Código o concepto…'}
                                    ariaLabel={`Concepto línea ${index + 1}`}
                                    error={lineError.tax_code}
                                    disabled={line.code === ''}
                                    fetchItems={fetchConcepts(line.code)}
                                    getKey={(input) => `${input.type}-${input.code}`}
                                    renderItem={(input) => (
                                        <div className="flex items-baseline gap-2">
                                            <span className="shrink-0 text-xs text-ink-3 tabular-nums w-10">{input.code}</span>
                                            <span className="flex-1 truncate" title={input.conception}>{input.conception}</span>
                                            <span className="shrink-0 text-xs tabular-nums">{input.porcentage !== null ? `${input.porcentage}%` : 'Variable'}</span>
                                        </div>
                                    )}
                                    onSelect={(input) => updateLine(line.id, {
                                        tax_code: input.code,
                                        tax_name: input.conception,
                                        porcentage: input.porcentage !== null ? String(input.porcentage) : '',
                                        editable_porcentage: input.porcentage === null,
                                    })}
                                    focusNextOnSelect
                                />
                            </div>
                            <label className="flex flex-col gap-1 min-w-0">
                                <span className="sm:hidden text-xs text-ink-3">Base</span>
                                <input
                                    aria-label={`Base línea ${index + 1}`}
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    value={line.base}
                                    onChange={(e) => updateLine(line.id, { base: e.target.value })}
                                    className={`${cellInput} ${lineError.base ? cellInputError : cellInputNormal} text-right`}
                                />
                            </label>
                            <label className="flex flex-col gap-1 min-w-0">
                                <span className="sm:hidden text-xs text-ink-3">Porcentaje</span>
                                <input
                                    aria-label={`Porcentaje línea ${index + 1}`}
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="%"
                                    value={line.porcentage}
                                    readOnly={!line.editable_porcentage}
                                    onChange={(e) => updateLine(line.id, { porcentage: e.target.value })}
                                    className={`${cellInput} ${lineError.porcentage ? cellInputError : cellInputNormal} text-right read-only:opacity-70`}
                                />
                            </label>
                            <span className="col-span-2 sm:col-span-1 self-center text-left sm:text-right text-sm tabular-nums">
                                <span className="sm:hidden text-xs text-ink-3">Retenido </span>${lineValue(line).toFixed(2)}
                            </span>
                            <button
                                type="button"
                                onClick={() => setLines(prev => prev.length > 1 ? prev.filter(item => item.id !== line.id) : prev)}
                                disabled={lines.length === 1}
                                aria-label={`Quitar línea ${index + 1}`}
                                className="self-center justify-self-end p-2 rounded-md text-ink-3 hover:text-danger disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                            >
                                <FaTrash className="text-xs" />
                            </button>
                        </div>
                    );
                })}
            </div>

            <div className="mt-3 flex items-center justify-between">
                <button type="button" onClick={() => setLines(prev => [...prev, newLine()])} className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline cursor-pointer">
                    <FaPlus className="text-xs" /> Agregar línea
                </button>
                <span className="text-sm font-semibold tabular-nums">Total retenido: ${total.toFixed(2)}</span>
            </div>
            {errors.items && <p className="mt-1 text-sm text-danger">{errors.items}</p>}
        </Modal>
    );
};
