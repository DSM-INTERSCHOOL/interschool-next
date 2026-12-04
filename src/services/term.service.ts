import {
    StageTeacher,
    SubTermRead,
    TermCreate,
    TermExtension,
    TermExtensionCreate,
    TermKey,
    TermRead,
    TermRelationPayload,
    TermUpdate,
} from "@/interfaces/ITerm";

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

// The terms a term is calculated from (its sub-terms), with how each one is
// aggregated into it.
export const getSubTerms = async ({ schoolId, ...key }: ServiceArgs & TermKey): Promise<SubTermRead[]> => {
    const response = await courseApi.get<SubTermRead[]>(`${termPath(schoolId, key)}/subterms`);
    return response.data;
};

// Refused (400) for the term itself or a term calculated from it.
export const associateSubTerm = async ({
    schoolId,
    subTermId,
    payload,
    ...key
}: ServiceArgs & TermKey & { subTermId: string; payload: TermRelationPayload }): Promise<void> => {
    await courseApi.post(`${termPath(schoolId, key)}/subterms/${encodeURIComponent(subTermId)}`, payload);
};

export const disassociateSubTerm = async ({
    schoolId,
    subTermId,
    ...key
}: ServiceArgs & TermKey & { subTermId: string }): Promise<void> => {
    await courseApi.delete(`${termPath(schoolId, key)}/subterms/${encodeURIComponent(subTermId)}`);
};

// ------------------------------------------------ capture extensions

export const getTermExtensions = async ({
    schoolId,
    includeRevoked = false,
    ...key
}: ServiceArgs & TermKey & { includeRevoked?: boolean }): Promise<TermExtension[]> => {
    const response = await courseApi.get<TermExtension[]>(`${termPath(schoolId, key)}/extensions`, {
        params: includeRevoked ? { include_revoked: true } : undefined,
    });
    return response.data;
};

export const createTermExtension = async ({
    schoolId,
    dto,
    ...key
}: ServiceArgs & TermKey & { dto: TermExtensionCreate }): Promise<TermExtension> => {
    const response = await courseApi.post<TermExtension>(`${termPath(schoolId, key)}/extensions`, dto);
    return response.data;
};

export const revokeTermExtension = async ({
    schoolId,
    extensionId,
}: ServiceArgs & { extensionId: string }): Promise<TermExtension> => {
    const response = await courseApi.delete<TermExtension>(
        `/${schoolId}/term-extensions/${encodeURIComponent(extensionId)}`,
    );
    return response.data;
};

// The teachers of a year's stage, with their top courses.
export const getStageTeachers = async ({
    schoolId,
    academicYearId,
    academicStageId,
}: ServiceArgs & { academicYearId: string; academicStageId: string }): Promise<StageTeacher[]> => {
    const response = await courseApi.get<StageTeacher[]>(
        `/${schoolId}/academic-years/${encodeURIComponent(academicYearId)}/academic-stages/${encodeURIComponent(academicStageId)}/teachers`,
    );
    return response.data;
};

// The teacher's capture extensions in force.
export const getPersonTermExtensions = async ({
    schoolId,
    personId,
    academicYearId,
}: ServiceArgs & { personId: string; academicYearId?: string }): Promise<TermExtension[]> => {
    const response = await courseApi.get<TermExtension[]>(
        `/${schoolId}/persons/${encodeURIComponent(personId)}/term-extensions`,
        { params: academicYearId ? { academic_year_id: academicYearId } : undefined },
    );
    return response.data;
};
