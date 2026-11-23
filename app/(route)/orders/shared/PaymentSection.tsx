"use client";

import { useFormInvoice } from "../context/FormInvoiceContext";
import { ORDER_VOUCHER_TYPE_SLUG, TRANSPORT_AUX_COD_PREFIX } from "@/constants";
import { usePlan } from "@/lib/hooks/usePlan";
import { usePaymentLines } from "../hooks/usePaymentLines";
import { FormSection } from "./FormSection";
import { OrderPaymentsSummary } from "./OrderPaymentsSummary";
import { PaymentAmount } from "./PaymentAmount";
import { PaymentLines } from "./PaymentLines";
import { PayMethods } from "./PayMethods";
import { PaymentInformation } from "./PaymentInformation";
import { Plate } from "./Plate";

// Agrupa placa (transporte), forma de pago SRI y cobro (contado / crédito / anticipo).
// Cada parte decide si se muestra; la sección se oculta si ninguna aplica.
export const PaymentSection = () => {

    const { invoice, voucherTypes, productOutputs, orderPayments } = useFormInvoice();
    const { canUseFinance } = usePlan();
    const { canSplit, isSplit } = usePaymentLines();

    const isFactura = voucherTypes.find((vt) => vt.id === Number(invoice.voucher_type_id))?.slug === ORDER_VOUCHER_TYPE_SLUG.FACTURA;
    const hasPlate = !!invoice.plate || productOutputs.some(item => item.aux_cod?.startsWith(TRANSPORT_AUX_COD_PREFIX));
    // Venta guardada con varias formas de pago: solo lectura
    const hasManyPayments = orderPayments.length > 1;

    if (!isFactura && !canUseFinance && !hasPlate && !hasManyPayments) return null;

    return (
        <FormSection title="Pago">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
                {hasManyPayments ? (
                    <OrderPaymentsSummary />
                ) : isSplit ? (
                    <PaymentLines />
                ) : (
                    <>
                        {/* Monto tras condición y caja/banco (con plan Financiero) o tras la forma de pago SRI */}
                        <PaymentInformation>{canSplit && canUseFinance && <PaymentAmount />}</PaymentInformation>
                        <PayMethods />
                        {canSplit && !canUseFinance && <PaymentAmount />}
                    </>
                )}
                <Plate />
            </div>
        </FormSection>
    );
};
