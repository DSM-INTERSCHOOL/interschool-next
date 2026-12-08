import { CoursePage } from "@/interfaces/IAcademicCatalog";
import { SubjectCreate, SubjectListParams, SubjectRead, SubjectUpdate } from "@/interfaces/ISubject";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

interface SubjectArgs extends ServiceArgs {
    subjectId: string;
}

// Single-subject routes take the plain subject_id ("PROG"), not the
// "{school}-{id}" internal id.
const subjectPath = (schoolId: ServiceArgs["schoolId"], subjectId: string) =>
    `/${schoolId}/subjects/${encodeURIComponent(subjectId)}`;

export const getSubjects = async ({
    schoolId,
    page,
    perPage,
    search,
    academicStageId,
}: ServiceArgs & SubjectListParams): Promise<CoursePage<SubjectRead>> => {
    const response = await courseApi.get<CoursePage<SubjectRead>>(`/${schoolId}/subjects`, {
        params: {
            page,
            per_page: perPage,
            search_query: search || undefined,
            filters: academicStageId ? `academic_stage_id:eq:${academicStageId}` : undefined,
        },
    });
    return response.data;
};

export const getSubject = async ({ schoolId, subjectId }: SubjectArgs): Promise<SubjectRead> => {
    const response = await courseApi.get<SubjectRead>(subjectPath(schoolId, subjectId));
    return response.data;
};

export const createSubject = async ({ schoolId, dto }: ServiceArgs & { dto: SubjectCreate }): Promise<SubjectRead> => {
    const response = await courseApi.post<SubjectRead>(`/${schoolId}/subjects`, dto);
    return response.data;
};

// `propagateYears`: the academic years whose group subjects that took its
// old classification (faculty, academy, department, category) take the new
// one; `propagateCurricula`: its curriculum subjects too.
export const updateSubject = async ({
    schoolId,
    subjectId,
    dto,
    propagateYears = [],
    propagateCurricula = false,
}: SubjectArgs & {
    dto: SubjectUpdate;
    propagateYears?: string[];
    propagateCurricula?: boolean;
}): Promise<SubjectRead> => {
    const params = new URLSearchParams();
    propagateYears.forEach((year) => params.append("propagate_years", year));
    if (propagateCurricula) params.append("propagate_curricula", "true");
    const query = params.toString();
    const response = await courseApi.patch<SubjectRead>(
        `${subjectPath(schoolId, subjectId)}${query ? `?${query}` : ""}`,
        dto,
    );
    return response.data;
};

export interface SubjectDependents {
    courses_by_year: Record<string, number>; // academic year key → group subjects
    curriculum_subjects: number;
}

// Its group subjects per year and curriculum subjects that have its value of
// any of `fields`: what changing them can reach.
export const getSubjectDependents = async ({
    schoolId,
    subjectId,
    fields,
}: SubjectArgs & { fields: string[] }): Promise<SubjectDependents> => {
    const params = new URLSearchParams();
    fields.forEach((field) => params.append("fields", field));
    const response = await courseApi.get<SubjectDependents>(
        `${subjectPath(schoolId, subjectId)}/dependents?${params.toString()}`,
    );
    return response.data;
};

export const deleteSubject = async ({ schoolId, subjectId }: SubjectArgs): Promise<void> => {
    await courseApi.delete(subjectPath(schoolId, subjectId));
};
