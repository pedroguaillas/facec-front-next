import Link from "next/link";
import { IconType } from "react-icons";
import { FaArrowRightArrowLeft, FaBoxOpen, FaCartShopping, FaFileInvoiceDollar, FaHandHoldingDollar, FaUsers } from "react-icons/fa6";

interface Action {
    href: string;
    label: string;
    hint: string;
    icon: IconType;
}

// Lo que se hace a diario, a un toque. Sin plan Financiero (sin cartera ni tesorería) se ofrecen catálogos
const actionsFor = (canUseFinance: boolean): Action[] => [
    { href: '/orders/create', label: 'Nueva factura', hint: 'Vender y emitir', icon: FaFileInvoiceDollar },
    { href: '/shops/create', label: 'Registrar compra', hint: 'Cargar XML o a mano', icon: FaCartShopping },
    ...(canUseFinance
        ? [
            { href: '/overdue', label: 'Cobrar', hint: 'Cartera pendiente', icon: FaHandHoldingDollar },
            { href: '/movements', label: 'Movimientos', hint: 'Caja y bancos', icon: FaArrowRightArrowLeft },
        ]
        : [
            { href: '/customers', label: 'Clientes', hint: 'Agregar o buscar', icon: FaUsers },
            { href: '/products', label: 'Productos', hint: 'Precios y stock', icon: FaBoxOpen },
        ]),
];

export const QuickActions = ({ canUseFinance }: { canUseFinance: boolean }) => (
    <nav aria-label="Accesos rápidos" className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
        {actionsFor(canUseFinance).map(({ href, label, hint, icon: Icon }, index) => (
            <Link
                key={href}
                href={href}
                // Entran uno tras otro (40 ms) y ceden un poco al tocar: confirma la pulsación en móvil
                style={{ '--stagger': `${index * 40}ms` } as React.CSSProperties}
                className="group animate-dash-in flex items-center gap-3 rounded-xl border border-line bg-surface p-3 lg:p-4 transition-[colors,transform] duration-150 hover:border-brand-ink/30 hover:bg-surface-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink transition-colors group-hover:bg-brand-ink group-hover:text-white dark:group-hover:text-slate-900">
                    <Icon className="text-base" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink-1 truncate">{label}</span>
                    <span className="block text-xs text-ink-3 truncate">{hint}</span>
                </span>
            </Link>
        ))}
    </nav>
);
