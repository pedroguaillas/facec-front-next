import { OrderProps } from "@/types/order";

// Saldo por cobrar de una venta de la lista. El backend manda `pending` (total − cobrado − retención):
// 0 en contado y > 0 en crédito o anticipo que no alcanzó. Sin ese campo (backend anterior) se calcula solo en crédito
export const orderPending = (order: OrderProps): number => {
    const { pending, payment_type, total, paid, retained } = order.atts;
    const value = pending !== undefined && pending !== null
        ? Number(pending)
        : payment_type === 'CREDITO' ? total - Number(paid ?? 0) - Number(retained ?? 0) : 0;
    return value > 0.005 ? Number(value.toFixed(2)) : 0;
};
