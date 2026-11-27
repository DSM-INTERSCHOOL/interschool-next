import { GradeAttributeKey } from "./ICurriculumSubject";

export type GradeValues = Record<GradeAttributeKey, string | null>;

// One row per student enrolled in the course; the grade fields are null
// when the student has no grade for the term yet.
export interface GradeRead extends GradeValues {
    grade_id: string | null;
    school_id: string;
    academic_year_id: string | null;
    group_id: string | null;
    subject_id: string;
    term_id: string | null;
    person_id: string;
    person_name: string;
    course_id: string;
    course_name: string;
    teacher_id: string | null;
    teacher_name: string | null;
    created: string | null;
    modified: string | null;
    // Only in the response to a save: whether each student's grade was stored.
    status?: "valid" | "invalid" | null;
    message?: string | null;
}

export interface GradeCreate extends GradeValues {
    school_id: string;
    academic_year_id: string;
    group_id: string;
    subject_id: string;
    term_id: string;
    person_id: string;
    course_id: string;
}
