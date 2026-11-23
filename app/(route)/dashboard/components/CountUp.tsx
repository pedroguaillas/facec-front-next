"use client";

import { useEffect, useState } from "react";

interface Props {
    value: number;
    duration?: number;
}

const currency = (value: number) =>
    value.toLocaleString("es-EC", { style: "currency", currency: "USD" });

// Monto que sube hasta su valor al cargar (solo la cifra protagonista del dashboard).
// Con "reducir movimiento" muestra el valor final directo; el servidor ya pinta el valor final
export const CountUp = ({ value, duration = 700 }: Props) => {
    const [shown, setShown] = useState(value);

    useEffect(() => {
        if (value === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setShown(value);
            return;
        }
        let frame = 0;
        const start = performance.now();
        const tick = (now: number) => {
            const progress = Math.min(1, (now - start) / duration);
            // Desaceleración (ease-out cúbica): rápido al inicio, se asienta suave
            setShown(value * (1 - Math.pow(1 - progress, 3)));
            if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [value, duration]);

    return (
        <>
            {/* Lectores de pantalla oyen solo el valor final */}
            <span aria-hidden="true">{currency(shown)}</span>
            <span className="sr-only">{currency(value)}</span>
        </>
    );
};
