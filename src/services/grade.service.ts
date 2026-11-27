import { CoursePage } from "@/interfaces/IAcademicCatalog";
import { GradeCreate, GradeRead } from "@/interfaces/IGrade";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

// One row per enrolled student, with their grade for the term (if any).
export const getCourseGrades = async ({
    schoolId,
    academicYearId,
    courseId,
    termId,
}: ServiceArgs & { academicYearId: string; courseId: string; termId: string }): Promise<GradeRead[]> => {
    const response = await courseApi.get<CoursePage<GradeRead>>(`/${schoolId}/grades`, {
        params: {
            filters_course: `academic_year_id:eq:${academicYearId},course_id:eq:${courseId}`,
            filters_grade: `term_id:eq:${termId}`,
        },
    });
    return response.data.data;
};

// Creates or updates the grades (one course and term per call). Returns the
// course's grades again, with `status`/`message` for each student sent.
export const saveGrades = async ({
    schoolId,
    grades,
}: ServiceArgs & { grades: GradeCreate[] }): Promise<GradeRead[]> => {
    const response = await courseApi.post<CoursePage<GradeRead>>(`/${schoolId}/grades`, grades);
    return response.data.data;
};

export const deleteGrade = async ({ schoolId, gradeId }: ServiceArgs & { gradeId: string }): Promise<void> => {
    await courseApi.delete(`/${schoolId}/grades/${encodeURIComponent(gradeId)}`);
};
