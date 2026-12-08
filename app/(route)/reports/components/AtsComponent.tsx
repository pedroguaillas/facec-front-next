"use client";

import { PrimaryButton, SegmentedControl, SelectOption } from "@/components";
import useAxiosAuth from "@/lib/hooks/useAxiosAuth";
import { useToast } from "@/context/ToastContext";
import { downloadFile } from "@/helpers/downloadHelper";
import { useState } from "react";

type Periodicity = "mensual" | "semestral";
type Semester = "06" | "12";

const MONTHS = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
].map((label, index) => ({ label, value: String(index + 1).padStart(2, "0") }));

const SEMESTERS: { label: string; value: Semester }[] = [
    { label: "Primero (enero – junio)", value: "06" },
    { label: "Segundo (julio – diciembre)", value: "12" },
];

const PERIODICITIES: { label: string; value: Periodicity }[] = [
    { label: "Mensual", value: "mensual" },
    { label: "Semestral", value: "semestral" },
];

// Por defecto se propone el último periodo cerrado (lo que normalmente se declara)
const today = new Date();
const currentYear = today.getFullYear();
const currentMonth = today.getMonth() + 1;
const prevMonthDate = new Date(currentYear, today.getMonth() - 1, 1);

const YEARS = Array.from({ length: 6 }, (_, i) => {
    const year = String(currentYear - i);
    return { label: year, value: year };
});

export const AtsComponent = () => {

    const [periodicity, setPeriodicity] = useState<Periodicity>("mensual");
    const [monthYear, setMonthYear] = useState(String(prevMonthDate.getFullYear()));
    const [month, setMonth] = useState(String(prevMonthDate.getMonth() + 1).padStart(2, "0"));
    const [semesterYear, setSemesterYear] = useState(String(currentMonth > 6 ? currentYear : currentYear - 1));
    const [semester, setSemester] = useState<Semester>(currentMonth > 6 ? "06" : "12");
    const [loading, setLoading] = useState(false);
    const axiosAuth = useAxiosAuth();
    const { toast } = useToast();

    const period = periodicity === "mensual"
        ? `${monthYear}-${month}`
        : `${semesterYear}-${semester}`;

    const fallbackName = periodicity === "mensual"
        ? `AT${month}${monthYear}.xml`
        : `AT${semester}${semesterYear}.xml`;

    const downloadAts = async () => {
        setLoading(true);
        const message = await downloadFile(axiosAuth, `ats/${period}`, { type: periodicity }, fallbackName);
        setLoading(false);
        if (message) toast(message, "error");
    };

    return (
        <div className="py-2">
            <strong className="font-bold">ATS (Anexo Transaccional Simplificado)</strong>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Genera el XML del ATS para cargarlo en el DIMM del SRI.
            </p>

            <div className="flex flex-col gap-2 mt-2">
                <SegmentedControl
                    label="Periodicidad"
                    name="ats-periodicity"
                    value={periodicity}
                    options={PERIODICITIES}
                    onChange={setPeriodicity}
                    disabled={loading}
                />

                <div className="flex flex-col sm:flex-row gap-2 sm:gap-4">
                    {periodicity === "mensual" ? (
                        <>
                            <div className="w-full sm:w-32">
                                <SelectOption label="Año" name="ats-month-year" options={YEARS} selectedValue={monthYear} handleSelect={e => setMonthYear(e.target.value)} disabled={loading} />
                            </div>
                            <div className="w-full sm:w-44">
                                <SelectOption label="Mes" name="ats-month" options={MONTHS} selectedValue={month} handleSelect={e => setMonth(e.target.value)} disabled={loading} />
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="w-full sm:w-32">
                                <SelectOption label="Año" name="ats-semester-year" options={YEARS} selectedValue={semesterYear} handleSelect={e => setSemesterYear(e.target.value)} disabled={loading} />
                            </div>
                            <div className="w-full sm:w-60">
                                <SelectOption label="Semestre" name="ats-semester" options={SEMESTERS} selectedValue={semester} handleSelect={e => setSemester(e.target.value as Semester)} disabled={loading} />
                            </div>
                        </>
                    )}
                </div>

                <div className="w-44 mt-2">
                    <PrimaryButton label="Descargar ATS" onClick={downloadAts} type="button" action="export" isLoading={loading} />
                </div>
            </div>
        </div>
    );
};
