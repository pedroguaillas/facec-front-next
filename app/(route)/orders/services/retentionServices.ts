import { handleApiRequest } from "@/helpers/apiHandler";
import { OrderRetention, OrderRetentionItem } from "@/types";
import { AxiosInstance } from "axios";

type ResRetention = { succes: boolean; retention: OrderRetention };

export interface RetentionManualForm {
    serie: string;
    date: string;
    authorization: string;
    items: OrderRetentionItem[];
}

// XML autorizado del SRI (o <comprobanteRetencion> suelto): el backend lo lee y no lo guarda
export const importOrderRetention = async (
    axiosAuth: AxiosInstance,
    orderId: string,
    xml: File,
) => {
    const form = new FormData();
    form.append('xml', xml);
    return handleApiRequest<ResRetention>(() => axiosAuth.post(`orders/${orderId}/retention/import`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
    }));
};

export const storeOrderRetention = async (
    axiosAuth: AxiosInstance,
    orderId: string,
    form: RetentionManualForm,
) => handleApiRequest<ResRetention>(() => axiosAuth.post(`orders/${orderId}/retention`, form));

export const deleteOrderRetention = async (
    axiosAuth: AxiosInstance,
    orderId: string,
) => handleApiRequest<ResRetention>(() => axiosAuth.delete(`orders/${orderId}/retention`));
