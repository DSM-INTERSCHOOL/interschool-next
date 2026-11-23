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

export const updateSubject = async ({
    schoolId,
    subjectId,
    dto,
}: SubjectArgs & { dto: SubjectUpdate }): Promise<SubjectRead> => {
    const response = await courseApi.patch<SubjectRead>(subjectPath(schoolId, subjectId), dto);
    return response.data;
};

export const deleteSubject = async ({ schoolId, subjectId }: SubjectArgs): Promise<void> => {
    await courseApi.delete(subjectPath(schoolId, subjectId));
};
