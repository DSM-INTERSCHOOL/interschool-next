import { CoursePage } from "@/interfaces/IAcademicCatalog";
import { GradeCreate, GradeRead, GradeSheet, SheetCourse, StudentGradeReport } from "@/interfaces/IGrade";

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
    course_id?: string;
    status: "valid" | "invalid";
    message: string;
}

// A grade of a term calculated with a formula that the formula couldn't
// calculate while propagating (its grade was deleted when `cleared`).
export interface FormulaWarning {
    course_id: string;
    course_name?: string | null;
    subject_id?: string | null;
    group_id?: string | null;
    term_id: string;
    term_description?: string | null;
    person_id: string;
    message: string;
    cleared: boolean;
}

// Creates or updates the grades (of one term; of one or more courses). Returns the
// status of each grade sent (invalid ones say why). `propagate` also
// recomputes the grades of the parent courses, up to the root (with the
// formulas that failed); the terms calculated from them are left to the API's
// recalculation queue (`recalcPending`, asked with getRecalcStatus from
// `recalcSince`).
// Who captures: a teacher (bound by the term's dates, or their extension)
// or the administrative capture (not bound by them). The API checks it.
export type CaptureRole = "TEACHER" | "ADMIN";
const captureHeaders = (mode?: CaptureRole) => (mode ? { "x-capture-mode": mode } : undefined);

export const saveGrades = async ({
    schoolId,
    grades,
    propagate = false,
    mode,
}: ServiceArgs & { grades: GradeCreate[]; propagate?: boolean; mode?: CaptureRole }): Promise<{
    statuses: GradeSaveStatus[];
    formulaWarnings: FormulaWarning[];
    recalcPending: boolean;
    recalcSince: string | null;
}> => {
    const response = await courseApi.post<
        CoursePage<GradeRead> & {
            statuses?: GradeSaveStatus[];
            formula_warnings?: FormulaWarning[];
            recalc_pending?: boolean;
            recalc_since?: string;
        }
    >(`/${schoolId}/grades`, grades, {
        params: propagate ? { propagate: true } : undefined,
        headers: captureHeaders(mode),
    });
    return {
        statuses: response.data.statuses ?? [],
        formulaWarnings: response.data.formula_warnings ?? [],
        recalcPending: response.data.recalc_pending ?? false,
        recalcSince: response.data.recalc_since ?? null,
    };
};

// A calculation of the queue that failed every attempt: the terms calculated
// from that course's grade (of that student and term) weren't calculated.
export interface RecalcFailure {
    course_id: string;
    person_id: string;
    term_id: string;
    message: string;
    at: string;
}

export interface RecalcStatus {
    // jobs (course, student, term) still to calculate
    pending: number;
    warnings: FormulaWarning[];
    failed?: RecalcFailure[];
}

// How many calculated terms of these students the API still has to calculate,
// and the formulas that failed calculating them (since `since`, ISO).
export const getRecalcStatus = async ({
    schoolId,
    personIds,
    since,
}: ServiceArgs & { personIds?: string[]; since?: string | null }): Promise<RecalcStatus> => {
    const response = await courseApi.get<RecalcStatus>(`/${schoolId}/grade-recalc/status`, {
        params: {
            ...(personIds && personIds.length > 0 ? { person_ids: personIds.join(",") } : {}),
            ...(since ? { since } : {}),
        },
    });
    return response.data;
};

// Deletes the grade and recalculates its parents without it (the terms
// calculated from them by the API's recalculation queue, from `recalcSince`).
export const deleteGrade = async ({
    schoolId,
    gradeId,
    mode,
}: ServiceArgs & { gradeId: string; mode?: CaptureRole }): Promise<{
    formulaWarnings: FormulaWarning[];
    recalcSince: string | null;
}> => {
    const response = await courseApi.delete<{ formula_warnings?: FormulaWarning[]; recalc_since?: string }>(
        `/${schoolId}/grades/${encodeURIComponent(gradeId)}`,
        { headers: captureHeaders(mode) },
    );
    return {
        formulaWarnings: response.data?.formula_warnings ?? [],
        recalcSince: response.data?.recalc_since ?? null,
    };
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
    mode,
}: ServiceArgs & { courseId: string; termId: string; mode?: CaptureRole }): Promise<number> => {
    const response = await courseApi.delete<{ deleted: number }>(`${coursePath(schoolId, courseId)}/sub-grades`, {
        params: { term_id: termId },
        headers: captureHeaders(mode),
    });
    return response.data.deleted;
};

// The reverse of deleteSubGrades: deletes the term's grades of the course
// itself, so it is calculated again from its sub-courses.
export const deleteOwnGrades = async ({
    schoolId,
    courseId,
    termId,
    mode,
}: ServiceArgs & { courseId: string; termId: string; mode?: CaptureRole }): Promise<number> => {
    const response = await courseApi.delete<{ deleted: number }>(`${coursePath(schoolId, courseId)}/own-grades`, {
        params: { term_id: termId },
        headers: captureHeaders(mode),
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

// A student's grades in a year, with the courses and terms they belong to.
export const getStudentGradeReport = async ({
    schoolId,
    personId,
    academicYearId,
}: ServiceArgs & { personId: string; academicYearId: string }): Promise<StudentGradeReport> => {
    const response = await courseApi.get<StudentGradeReport>(`/${schoolId}/persons/${personId}/grade-report`, {
        params: { academic_year_id: academicYearId },
    });
    return response.data;
};
