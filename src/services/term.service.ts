import { TermCreate, TermKey, TermRead, TermUpdate } from "@/interfaces/ITerm";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

const scopedPath = (schoolId: ServiceArgs["schoolId"], academicYearId: string, academicStageId: string) =>
    `/${schoolId}/academic-years/${encodeURIComponent(academicYearId)}/academic-stages/${encodeURIComponent(academicStageId)}/terms`;

const termPath = (schoolId: ServiceArgs["schoolId"], key: TermKey) =>
    `${scopedPath(schoolId, key.academicYearId, key.academicStageId)}/${encodeURIComponent(key.termId)}`;

// Every term of the school, optionally narrowed to a year and/or stage.
export const getTerms = async ({
    schoolId,
    academicYearId,
    academicStageId,
}: ServiceArgs & { academicYearId?: string; academicStageId?: string }): Promise<TermRead[]> => {
    const filters = [
        academicYearId && `academic_year_id:eq:${academicYearId}`,
        academicStageId && `academic_stage_id:eq:${academicStageId}`,
    ].filter(Boolean);
    const response = await courseApi.get<{ data: TermRead[] }>(`/${schoolId}/terms`, {
        params: { filters: filters.length ? filters.join(",") : undefined, page: 1, per_page: 2000 },
    });
    return response.data.data;
};

export const getTerm = async ({ schoolId, ...key }: ServiceArgs & TermKey): Promise<TermRead> => {
    const response = await courseApi.get<TermRead>(termPath(schoolId, key));
    return response.data;
};

export const createTerm = async ({ schoolId, dto }: ServiceArgs & { dto: TermCreate }): Promise<TermRead> => {
    const response = await courseApi.post<TermRead>(
        scopedPath(schoolId, dto.academic_year_id, dto.academic_stage_id),
        dto,
    );
    return response.data;
};

export const updateTerm = async ({
    schoolId,
    dto,
    ...key
}: ServiceArgs & TermKey & { dto: TermUpdate }): Promise<TermRead> => {
    const response = await courseApi.patch<TermRead>(termPath(schoolId, key), dto);
    return response.data;
};

// Refused (400) while the term has grades.
export const deleteTerm = async ({ schoolId, ...key }: ServiceArgs & TermKey): Promise<void> => {
    await courseApi.delete(termPath(schoolId, key));
};
