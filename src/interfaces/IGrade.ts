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
    // The letter or special mark ("A", "NP") captured instead of a number.
    mark_letter?: string | null;
    school_id: string;
    academic_year_id: string;
    group_id: string;
    subject_id: string;
    term_id: string;
    person_id: string;
    course_id: string;
    // who captures (the session's person)
    created_by?: string | null;
    modified_by?: string | null;
}

// How a course's grades are captured and shown (its GradeConfig).
export interface LetterScaleEntry {
    letter: string;
    value?: number | null; // the number a captured letter stands for
    min_value?: number | null; // numbers shown as the letter: [min, max)
    max_value?: number | null;
}

export interface SpecialMark {
    code: string; // "NP", "EX"
    label?: string | null;
    effect: "ZERO" | "EXCLUDE"; // counts as the lowest grade, or not at all
}

export interface CourseGradeFormat {
    grade_config_id?: string | null;
    // where the config comes from: the course's own, its curriculum's or a
    // general one; and from when it applies
    grade_config_scope?: "COURSE" | "CURRICULUM" | "GENERAL" | null;
    grade_config_effective_date?: string | null;
    applied_types?: string[];
    capture_format: "NUMERIC" | "LETTER";
    capture_decimals?: number | null; // with numbers: decimals typed (0: whole; null: any)
    display_format: "NUMERIC" | "LETTER" | "BOTH";
    letter_scale: LetterScaleEntry[];
    special_marks?: SpecialMark[];
    letters_only: boolean;
    scale: { min_grade: number; max_grade: number; min_passed_grade: number; source: string } | null;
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
    grade_format?: CourseGradeFormat;
    // taken by blocks: each student's grades come from the block they take
    divisible?: boolean | null;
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
    mark_letter?: string | null; // the letter or special mark captured
    display_letter?: string | null; // the letter its number shows as
    mark_excluded?: boolean | null; // doesn't count (EXCLUDE, or all below it)
}

export interface GradeSheet {
    course_id: string;
    term_id: string;
    // The term is calculated from its sub-terms: nothing is captured in it.
    term_calculated?: boolean;
    courses: SheetCourse[];
    relations: SheetRelation[];
    students: SheetStudent[];
    grades: SheetGrade[];
    // courses taken by blocks: the block each student takes for them
    blocks?: SheetBlock[];
    // a filtered term: only the students that meet its condition are in it
    filter?: SheetFilter | null;
}

export interface SheetFilter {
    condition?: string | null; // as people read it
    formula?: string | null;
    total: number;
    shown: number;
    hidden: number;
    // hidden students with grades in the term (kept, not shown)
    hidden_with_grades: number;
    // students whose condition couldn't be evaluated (shown)
    errors: { person_id: string; person_name?: string | null; message: string }[];
}

export interface SheetBlock {
    course_id: string;
    person_id: string;
    block: { course_id: string; name: string; group_id: string };
}

// A student's grades in a year: the trees of the courses they're enrolled in,
// the terms of their stages and their grades.
export interface ReportCourse {
    course_id: string;
    root_id: string;
    name: string;
    subject_id: string;
    subject_type?: string | null;
    record_number?: number | string | null;
    position?: number | null;
    group_id: string;
    academic_stage_id?: string | null;
    is_root?: boolean | null;
    divisible?: boolean | null;
    // A sub-course of the block the student takes a divisible course for
    // (it goes below that course).
    block_id?: string | null;
}

export interface ReportTerm {
    term_id: string;
    academic_stage_id: string;
    description?: string | null;
    type?: string | null;
}

export interface ReportGrade {
    grade_id: string;
    course_id: string;
    term_id: string;
    mark?: string | number | null;
    mark_letter?: string | null;
    mark_excluded?: boolean | null;
    absence?: string | number | null;
    behavior?: string | number | null;
    extra1?: string | number | null;
    extra2?: string | number | null;
    extra3?: string | number | null;
    note?: string | null;
    // retroalimentación: text for the student, like the note
    feedback?: string | null;
    // what it shows, as its course's config says (number, letter or both)
    display?: string;
    // below the passing grade of its scale
    failing?: boolean;
}

export interface StudentGradeReport {
    person_id: string;
    academic_year_id: string;
    terms: ReportTerm[];
    courses: ReportCourse[];
    relations: { parent_id: string; child_id: string }[];
    grades: ReportGrade[];
    // courses taken by blocks: the student's block
    blocks: { course_id: string; block: { course_id: string; name: string; group_id: string } }[];
}
