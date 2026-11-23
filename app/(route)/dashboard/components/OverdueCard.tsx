import Link from "next/link";
import { FaArrowRight } from "react-icons/fa6";

interface Props {
    totalOverdue: number;
    partiesCount: number;
}

const currency = (value: number) =>
    value.toLocaleString("es-EC", { style: "currency", currency: "USD" });

// Con vencidos se vuelve alerta (tinte + franja a la izquierda) y dice qué hacer; al día queda tranquila
export const OverdueCard = ({ totalOverdue, partiesCount }: Props) => {
    const hasOverdue = totalOverdue > 0;

    return (
        <Link
            href="/overdue"
            className={`group relative overflow-hidden rounded-xl border p-5 lg:p-6 flex flex-col gap-3 transition-colors ${hasOverdue
                ? 'border-sri-fail/25 bg-sri-fail-soft hover:bg-sri-fail/15'
                : 'border-line bg-surface hover:bg-surface-hover'}`}
        >
            {hasOverdue && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-sri-fail" />}
            <p className={`text-xs font-semibold uppercase tracking-wider ${hasOverdue ? 'text-sri-fail' : 'text-ink-3'}`}>
                Cartera vencida
            </p>
            <span className={`font-mono text-3xl font-semibold tracking-tight tabular-nums ${hasOverdue ? 'text-sri-fail' : 'text-ink-1'}`}>
                {currency(totalOverdue)}
            </span>
            {hasOverdue ? (
                <p className="text-sm text-ink-2">
                    {partiesCount} {partiesCount === 1 ? 'cuenta vencida' : 'cuentas vencidas'} entre clientes y proveedores.{' '}
                    <span className="font-medium text-ink-1">Cobra primero lo más antiguo.</span>
                </p>
            ) : (
                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-sri-ok">
                    <span className="size-2 rounded-full bg-sri-ok" aria-hidden="true" />
                    Todo al día, sin cuentas vencidas.
                </p>
            )}
            <span className={`mt-auto inline-flex items-center gap-1.5 text-sm font-medium ${hasOverdue ? 'text-sri-fail' : 'text-brand-ink'}`}>
                {hasOverdue ? 'Ver a quién cobrar' : 'Ver cartera'}
                <FaArrowRight className="text-xs transition-transform group-hover:translate-x-0.5" />
            </span>
        </Link>
    );
};
