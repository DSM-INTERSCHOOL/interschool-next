import { CourseCloneRequest, CourseCloneResult, CourseCloneSummaryRow } from "@/interfaces/ICourseClone";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

// Copies the subjects of a group in a year (with their sub-courses and
// records). Subjects already in the target are skipped, not changed.
export const cloneGroupCourses = async ({
    schoolId,
    dto,
}: ServiceArgs & { dto: CourseCloneRequest }): Promise<CourseCloneResult> => {
    const response = await courseApi.post<CourseCloneResult>(`/${schoolId}/course-clones`, dto);
    return response.data;
};

// How many subjects and courses each group has in each of the years.
export const getCloneSummary = async ({
    schoolId,
    academicYearIds,
    groupIds,
}: ServiceArgs & { academicYearIds: string[]; groupIds?: string[] }): Promise<CourseCloneSummaryRow[]> => {
    const response = await courseApi.get<CourseCloneSummaryRow[]>(`/${schoolId}/course-clones/summary`, {
        params: {
            academic_year_ids: academicYearIds.join(","),
            group_ids: groupIds?.length ? groupIds.join(",") : undefined,
        },
    });
    return response.data;
};
