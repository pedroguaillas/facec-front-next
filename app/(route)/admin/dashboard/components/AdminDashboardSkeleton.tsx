// Esqueleto con la misma forma del resumen (6 indicadores, gráfico + panel, 4 paneles, gráfico + panel):
// mientras carga ya se ve dónde va cada dato y nada salta cuando llega
const Bar = ({ className = '' }: { className?: string }) => (
    <span className={`block rounded bg-line-strong/60 motion-safe:animate-pulse ${className}`} />
);

const PanelSkeleton = ({ rows = 4, className = '' }: { rows?: number; className?: string }) => (
    <div className={`rounded-xl border border-line bg-surface p-5 ${className}`}>
        <Bar className="h-3 w-32 mb-5" />
        <div className="space-y-4">
            {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="flex items-center justify-between gap-4">
                    <div className="flex-1 space-y-1.5">
                        <Bar className="h-3 w-3/5" />
                        <Bar className="h-2.5 w-1/4" />
                    </div>
                    <Bar className="h-3 w-14" />
                </div>
            ))}
        </div>
    </div>
);

const ChartSkeleton = () => (
    <div className="rounded-xl border border-line bg-surface p-5">
        <Bar className="h-3 w-40 mb-6" />
        <div className="flex items-end gap-2 h-52">
            {[40, 65, 30, 80, 55, 70, 45, 90, 60, 35, 75, 50].map((height, i) => (
                <span key={i} className="flex-1 rounded-t bg-line-strong/50 motion-safe:animate-pulse" style={{ height: `${height}%` }} />
            ))}
        </div>
    </div>
);

export const AdminDashboardSkeleton = () => (
    <div className="flex flex-col gap-4" role="status" aria-label="Cargando resumen">
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
                    <Bar className="h-2.5 w-3/4" />
                    <Bar className="h-6 w-1/2" />
                    <Bar className="h-2.5 w-2/3" />
                </div>
            ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start">
            <ChartSkeleton />
            <PanelSkeleton rows={5} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2 items-start">
            <PanelSkeleton />
            <PanelSkeleton />
        </div>
        <span className="sr-only">Cargando resumen…</span>
    </div>
);
