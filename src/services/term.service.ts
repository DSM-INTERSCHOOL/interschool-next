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

// The campus of a term's key, as the API takes it (none: the general term).
const campusParams = (key: Pick<TermKey, "campusId">) => (key.campusId ? { campus_id: key.campusId } : {});

// Every term of the school (every campus's), optionally narrowed to a year
// and/or stage, and to the terms a campus takes (`campusId`, or `groupId`:
// its campus): its own of each stage and year, or the general ones where it
// has none.
export const getTerms = async ({
    schoolId,
    academicYearId,
    academicStageId,
    campusId,
    groupId,
}: ServiceArgs & {
    academicYearId?: string;
    academicStageId?: string;
    campusId?: string | null;
    groupId?: string | null;
}): Promise<TermRead[]> => {
    const filters = [
        academicYearId && `academic_year_id:eq:${academicYearId}`,
        academicStageId && `academic_stage_id:eq:${academicStageId}`,
    ].filter(Boolean);
    const response = await courseApi.get<{ data: TermRead[] }>(`/${schoolId}/terms`, {
        params: {
            filters: filters.length ? filters.join(",") : undefined,
            page: 1,
            per_page: 2000,
            campus_id: campusId || undefined,
            group_id: groupId || undefined,
        },
    });
    return response.data.data;
};

export const getTerm = async ({ schoolId, ...key }: ServiceArgs & TermKey): Promise<TermRead> => {
    const response = await courseApi.get<TermRead>(termPath(schoolId, key), { params: campusParams(key) });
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
    const response = await courseApi.patch<TermRead>(termPath(schoolId, key), dto, { params: campusParams(key) });
    return response.data;
};

// Refused (400) while the term has grades.
export const deleteTerm = async ({ schoolId, ...key }: ServiceArgs & TermKey): Promise<void> => {
    await courseApi.delete(termPath(schoolId, key), { params: campusParams(key) });
};

// The terms a term is calculated from (its sub-terms), with how each one is
// aggregated into it.
export const getSubTerms = async ({ schoolId, ...key }: ServiceArgs & TermKey): Promise<SubTermRead[]> => {
    const response = await courseApi.get<SubTermRead[]>(`${termPath(schoolId, key)}/subterms`, {
        params: campusParams(key),
    });
    return response.data;
};

// Refused (400) for the term itself or a term calculated from it.
export const associateSubTerm = async ({
    schoolId,
    subTermId,
    payload,
    ...key
}: ServiceArgs & TermKey & { subTermId: string; payload: TermRelationPayload }): Promise<void> => {
    await courseApi.post(`${termPath(schoolId, key)}/subterms/${encodeURIComponent(subTermId)}`, payload, {
        params: campusParams(key),
    });
};

export const disassociateSubTerm = async ({
    schoolId,
    subTermId,
    ...key
}: ServiceArgs & TermKey & { subTermId: string }): Promise<void> => {
    await courseApi.delete(`${termPath(schoolId, key)}/subterms/${encodeURIComponent(subTermId)}`, {
        params: campusParams(key),
    });
};

// Copies the stage's general terms (and how they're calculated from their
// sub-terms) into a campus, to give it terms of its own. Refused (409) if the
// campus already has terms for the stage and year.
export const copyTermsToCampus = async ({
    schoolId,
    academicYearId,
    academicStageId,
    campusId,
}: ServiceArgs & { academicYearId: string; academicStageId: string; campusId: string }): Promise<TermRead[]> => {
    const response = await courseApi.post<TermRead[]>(
        `${scopedPath(schoolId, academicYearId, academicStageId)}/copy-to-campus`,
        null,
        { params: { campus_id: campusId } },
    );
    return response.data;
};

// ------------------------------------------------ capture extensions

export const getTermExtensions = async ({
    schoolId,
    includeRevoked = false,
    ...key
}: ServiceArgs & TermKey & { includeRevoked?: boolean }): Promise<TermExtension[]> => {
    const response = await courseApi.get<TermExtension[]>(`${termPath(schoolId, key)}/extensions`, {
        params: { ...campusParams(key), ...(includeRevoked ? { include_revoked: true } : {}) },
    });
    return response.data;
};

export const createTermExtension = async ({
    schoolId,
    dto,
    ...key
}: ServiceArgs & TermKey & { dto: TermExtensionCreate }): Promise<TermExtension> => {
    const response = await courseApi.post<TermExtension>(`${termPath(schoolId, key)}/extensions`, dto, {
        params: campusParams(key),
    });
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

// The teachers of a year's stage, with their top courses. With `campusId`
// (null or "": the general terms), only their courses that take the terms
// of that campus (when some campus has terms of its own).
export const getStageTeachers = async ({
    schoolId,
    academicYearId,
    academicStageId,
    campusId,
}: ServiceArgs & {
    academicYearId: string;
    academicStageId: string;
    campusId?: string | null;
}): Promise<StageTeacher[]> => {
    const response = await courseApi.get<StageTeacher[]>(
        `/${schoolId}/academic-years/${encodeURIComponent(academicYearId)}/academic-stages/${encodeURIComponent(academicStageId)}/teachers`,
        { params: campusId === undefined ? undefined : { campus_id: campusId ?? "" } },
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
