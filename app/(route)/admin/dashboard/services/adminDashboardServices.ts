import { AxiosInstance } from "axios";
import { handleApiRequest } from "@/helpers/apiHandler";
import { AdminDashboard, ApiResponse } from "@/types";

// El backend cachea el resumen 5 min; `fresh` lo recalcula (botón "Actualizar") y deja la caché nueva
export const getAdminDashboard = async (
    axiosAuth: AxiosInstance,
    fresh = false,
): Promise<ApiResponse<AdminDashboard>> =>
    handleApiRequest<AdminDashboard>(() => axiosAuth.get('admin/dashboard', { params: fresh ? { fresh: 1 } : undefined }));
