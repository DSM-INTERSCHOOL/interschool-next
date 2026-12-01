import { CoursePage } from "@/interfaces/IAcademicCatalog";
import { GradeCreate, GradeRead, GradeSheet, SheetCourse } from "@/interfaces/IGrade";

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

export interface GradeSaveStatus {
    person_id: string;
    status: "valid" | "invalid";
    message: string;
}

// Creates or updates the grades (one course and term per call). Returns the
// status of each grade sent (invalid ones say why). `propagate` also
// recomputes the grades of the parent courses, up to the root.
export const saveGrades = async ({
    schoolId,
    grades,
    propagate = false,
}: ServiceArgs & { grades: GradeCreate[]; propagate?: boolean }): Promise<GradeSaveStatus[]> => {
    const response = await courseApi.post<CoursePage<GradeRead> & { statuses?: GradeSaveStatus[] }>(
        `/${schoolId}/grades`,
        grades,
        { params: propagate ? { propagate: true } : undefined },
    );
    return response.data.statuses ?? [];
};

export const deleteGrade = async ({ schoolId, gradeId }: ServiceArgs & { gradeId: string }): Promise<void> => {
    await courseApi.delete(`/${schoolId}/grades/${encodeURIComponent(gradeId)}`);
};

const coursePath = (schoolId: ServiceArgs["schoolId"], courseId: string) =>
    `/${schoolId}/courses/${encodeURIComponent(courseId)}`;

// The course with its subtree, its students and the term's grades.
export const getGradeSheet = async ({
    schoolId,
    courseId,
    termId,
}: ServiceArgs & { courseId: string; termId: string }): Promise<GradeSheet> => {
    const response = await courseApi.get<GradeSheet>(`${coursePath(schoolId, courseId)}/grade-sheet`, {
        params: { term_id: termId },
    });
    return response.data;
};

// Deletes the term's grades of every course below the course, so it can be
// graded directly. Returns how many were deleted.
export const deleteSubGrades = async ({
    schoolId,
    courseId,
    termId,
}: ServiceArgs & { courseId: string; termId: string }): Promise<number> => {
    const response = await courseApi.delete<{ deleted: number }>(`${coursePath(schoolId, courseId)}/sub-grades`, {
        params: { term_id: termId },
    });
    return response.data.deleted;
};

// The reverse of deleteSubGrades: deletes the term's grades of the course
// itself, so it is calculated again from its sub-courses.
export const deleteOwnGrades = async ({
    schoolId,
    courseId,
    termId,
}: ServiceArgs & { courseId: string; termId: string }): Promise<number> => {
    const response = await courseApi.delete<{ deleted: number }>(`${coursePath(schoolId, courseId)}/own-grades`, {
        params: { term_id: termId },
    });
    return response.data.deleted;
};

// The top courses a teacher teaches (their sub-courses come with the sheet).
export const getTeachingCourses = async ({
    schoolId,
    personId,
    academicYearId,
}: ServiceArgs & { personId: string; academicYearId?: string }): Promise<SheetCourse[]> => {
    const response = await courseApi.get<SheetCourse[]>(
        `/${schoolId}/persons/${encodeURIComponent(personId)}/teaching-courses`,
        { params: { academic_year_id: academicYearId || undefined } },
    );
    return response.data;
};

// Recomputes, in every term, the course's grades calculated from its
// sub-courses (after adding sub-courses: an average counts every child).
export const recalculateCourseGrades = async ({
    schoolId,
    courseId,
}: ServiceArgs & { courseId: string }): Promise<number> => {
    const response = await courseApi.post<{ recalculated: number }>(
        `${coursePath(schoolId, courseId)}/recalculate-grades`,
    );
    return response.data.recalculated;
};

export interface SubCourseDeletion {
    deleted_courses: number;
    deleted_grades: number;
    recalculated: number;
}

// Deletes a sub-course (continuous evaluation, aspect or record) with its own
// sub-courses and their grades in every term; the parent is recomputed.
export const deleteSubCourse = async ({
    schoolId,
    parentCourseId,
    childCourseId,
}: ServiceArgs & { parentCourseId: string; childCourseId: string }): Promise<SubCourseDeletion> => {
    const response = await courseApi.delete<SubCourseDeletion>(
        `${coursePath(schoolId, parentCourseId)}/sub-courses/${encodeURIComponent(childCourseId)}`,
    );
    return response.data;
};
