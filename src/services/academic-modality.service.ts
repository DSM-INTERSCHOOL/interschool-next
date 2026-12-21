import { IAcademicModality } from "@/interfaces/IAcademicModality";
import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";

export const getAcademicModalities = async (): Promise<IAcademicModality[]> => {
    const { schoolId } = getOrgConfig();
    const response = await api.get<IAcademicModality[]>(`/${schoolId}/academic-modalities`);
    return response.data;
};
