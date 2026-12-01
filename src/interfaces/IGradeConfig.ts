import { LetterScaleEntry, SpecialMark } from "./IGrade";

// Grade config of course-graph: how the grades of a stage (or of a program,
// modality or program year of it) are captured, calculated and shown, from
// a date. The settings at its level are for every type of course;
// `type_rules` changes them for some types of course and `term_rules` for
// the grades of some types of calculated term.

export type RoundingOperation = "HALF_UP" | "HALF_DOWN" | "TRUNCATE";
export type CaptureFormat = "NUMERIC" | "LETTER";
export type DisplayFormat = "NUMERIC" | "LETTER" | "BOTH";
export type AverageMode = "TOTAL" | "INCREMENTAL";

export interface GradeSettings {
    rounding_operation: RoundingOperation;
    rounding_decimals: number;
    capture_format: CaptureFormat;
    capture_decimals: number | null; // with numbers: decimals typed (0: whole)
    display_format: DisplayFormat;
    letter_scale: LetterScaleEntry[];
    min_grade: number | null;
    max_grade: number | null;
    min_passed_grade: number | null;
    special_marks: SpecialMark[];
}

// Only what is given changes (null: the config's).
export type GradeTypeRule = { course_types: string[] } & { [K in keyof GradeSettings]?: GradeSettings[K] | null };

export interface GradeTermRule {
    term_types: string[];
    average_mode: AverageMode;
    rounding_operation?: RoundingOperation | null;
    rounding_decimals?: number | null;
    display_format?: DisplayFormat | null;
    letter_scale?: LetterScaleEntry[] | null;
}

export interface GradeConfigFields extends GradeSettings {
    effective_date: string; // YYYY-MM-DD
    type_rules: GradeTypeRule[];
    term_rules: GradeTermRule[];
    modified_by?: string | null;
}

// Where it applies: the stage (required); program, modality and program
// year narrow it (empty: all).
export interface GradeConfigScope {
    academic_stage_id: string;
    academic_program_id: string | null;
    academic_modality_id: string | null;
    program_year_id: string | null;
}

export interface GradeConfigCreate extends GradeConfigFields, GradeConfigScope {
    school_id: string;
    grade_config_id: string;
    created_by?: string | null;
}

export interface GradeConfigRead extends GradeConfigCreate {
    grade_config_internal_id: string;
    effective_date: string;
    created: string;
    modified: string;
}
