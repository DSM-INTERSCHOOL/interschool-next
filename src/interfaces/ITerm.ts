// Grading period (course-graph `Term`). Its key is (school, academic year,
// academic stage, term_id). Times are "YYYY-MM-DD HH:MM:SS" strings.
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
    created_by?: string | null;
}

export type TermUpdate = TermFields;

export interface TermRead extends TermCreate {
    created?: string | null;
    modified?: string | null;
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
}
