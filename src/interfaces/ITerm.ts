// Grading period (course-graph `Term`). Its key is (school, academic year,
// academic stage, campus, term_id): a term without campus_id is the stage's
// general one; a campus with terms of its own for the stage and year takes
// those instead (its groups' courses). Times are "YYYY-MM-DD HH:MM:SS" strings.
export interface TermFields {
    description?: string | null;
    status?: string | null;
    type?: string | null;
    opening_time: string;
    closing_time: string;
    publication_time: string;
    attendance_start_date?: string | null;
    attendance_end_date?: string | null;
    is_filtered: boolean;
    filter_condition?: string | null;
    filter_formula?: string | null;
    scope?: string | null; // older data, no longer used: the type says it
    is_final?: boolean; // older data, no longer used: the type FINAL says it
    academic_program_id?: string | null;
    academic_modality_id?: string | null;
    // How a calculated term gets its grades: SUBPERIODOS (or none), from its
    // sub-terms; FORMULA, with a formula of the catalog (formula_id).
    calculation_mode?: "SUBPERIODOS" | "FORMULA" | null;
    formula_id?: string | null;
    modified_by?: string | null;
}

export interface TermCreate extends TermFields {
    school_id: string;
    academic_year_id: string;
    academic_stage_id: string;
    term_id: string;
    // the campus whose term it is; none: the general one (every campus
    // without terms of its own)
    campus_id?: string | null;
    created_by?: string | null;
}

export type TermUpdate = TermFields;

export interface TermRead extends TermCreate {
    created?: string | null;
    modified?: string | null;
    // capture extensions for some teachers in force (in lists)
    active_extensions?: number | null;
}

// A later closing time of the term's capture for a teacher: in all their
// courses of the term's stage, or only in `course_ids` (their top courses).
// The term's dates bind only the teachers' capture.
export interface TermExtension {
    extension_id: string;
    academic_year_id: string;
    academic_stage_id: string;
    campus_id?: string | null;
    term_id: string;
    person_id: string;
    person_name?: string;
    course_ids: string[];
    closing_time: string;
    reason: string;
    created: string;
    created_by?: string | null;
    revoked?: string | null;
    revoked_by?: string | null;
}

export interface TermExtensionCreate {
    person_id: string;
    course_ids: string[];
    closing_time: string;
    reason: string;
}

// A teacher of a year's stage, with their top courses.
export interface StageTeacher {
    person_id: string;
    name: string;
    courses: { course_id: string; name: string; group_id?: string | null; academic_program_id?: string | null }[];
}

// How a sub-term is aggregated into the term calculated from it (parallel
// lists, as the API returns them).
export interface TermRelationData {
    grade_attributes: string[];
    aggregation_types: string[];
    weights: number[];
    // A sub-term of a term in formula mode: one its formula reads.
    formula?: boolean | null;
}

export interface SubTermRead {
    sub_term: TermRead;
    relationship_type: string;
    relationship_data: TermRelationData;
}

// What the API takes to relate a sub-term: per grade attribute, its
// aggregation and weight.
export interface TermRelationPayload {
    grade_attributes: Record<string, { aggregation_type: string; weight: string }>;
}

export interface TermKey {
    academicYearId: string;
    academicStageId: string;
    termId: string;
    // the campus whose term it is; none: the general one
    campusId?: string | null;
}
