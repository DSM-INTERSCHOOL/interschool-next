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

// Grade capture sheet: a course with its whole subtree, the students
// enrolled in it and the term's grades of every course in the subtree.
export interface SheetCourse {
    course_id: string;
    school_id: string;
    name: string;
    subject_id: string;
    subject_type?: string | null;
    record_number?: number | string | null;
    position?: number | null;
    ordering?: string | null;
    group_id: string;
    academic_year_id: string;
    academic_stage_id: string;
    curriculum_id?: number | string | null;
    is_root?: boolean | null;
    teachers?: { person_id: string; name: string }[];
}

export interface SheetRelation {
    parent_id: string;
    child_id: string;
    association_type?: string | null;
    grade_attributes?: GradeAttributeKey[] | null;
    aggregation_types?: string[] | null;
    weights?: number[] | null;
}

export interface SheetStudent {
    person_id: string;
    person_name: string;
}

export interface SheetGrade extends Partial<GradeValues> {
    grade_id: string;
    course_id: string;
    person_id: string;
    term_id: string;
}

export interface GradeSheet {
    course_id: string;
    term_id: string;
    courses: SheetCourse[];
    relations: SheetRelation[];
    students: SheetStudent[];
    grades: SheetGrade[];
}
