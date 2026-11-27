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
    scope: string;
    is_final: boolean;
    academic_program_id?: string | null;
    academic_modality_id?: string | null;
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

export interface TermKey {
    academicYearId: string;
    academicStageId: string;
    termId: string;
}
