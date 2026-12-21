import { LetterScaleEntry, SpecialMark } from "./IGrade";

// Grade config of course-graph: how the grades of a stage (or of a program,
// modality or program year of it) are captured, calculated and shown, from
// a date. The settings at its level are for every type of course;
// `type_rules` changes them for some types of course and `term_rules` for
// the grades of some types of calculated term.

export type RoundingOperation = "HALF_UP" | "HALF_DOWN" | "TRUNCATE";
// How a calculated grade below the passing grade is rounded instead (null:
// as any other).
export type FailingRounding = "FLOOR" | "TRUNCAR" | "MAXIMA_REPROBATORIA" | "CALIFICACION_MINIMA" | "CONSTANTE";
export type CaptureFormat = "NUMERIC" | "LETTER";
export type DisplayFormat = "NUMERIC" | "LETTER" | "BOTH";
export type AverageMode = "TOTAL" | "INCREMENTAL" | "COMPLETE";

export interface GradeSettings {
    rounding_operation: RoundingOperation;
    rounding_decimals: number;
    failing_rounding?: FailingRounding | null;
    failing_constant?: string | null; // CONSTANTE's: a number or a special mark's code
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
    failing_rounding?: FailingRounding | null;
    failing_constant?: string | null;
    display_format?: DisplayFormat | null;
    letter_scale?: LetterScaleEntry[] | null;
}

export interface GradeConfigFields extends GradeSettings {
    effective_date: string; // YYYY-MM-DD
    type_rules: GradeTypeRule[];
    term_rules: GradeTermRule[];
    modified_by?: string | null;
}

// Where it applies, one of:
// - general: the stage, in every campus or in one (`campus_id`: the courses
//   of its groups, over the configs of every campus); program, modality and
//   program year narrow it (empty: all);
// - a curriculum (`curriculum_id`, the rest null): its courses, over the
//   general configs while one of its versions has started;
// - a root course (`course_id`: a subject of a group in a year, the rest
//   null): it and its sub-courses, over its curriculum's and the general
//   configs while one of its versions has started.
export interface GradeConfigScope {
    academic_stage_id: string | null;
    campus_id: string | null;
    academic_program_id: string | null;
    academic_modality_id: string | null;
    program_year_id: string | null;
    curriculum_id: string | null;
    course_id: string | null;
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
    modified_by?: string | null;
    // the last recalculation of the grades it applies to
    recalculated?: string | null;
    recalculated_by?: string | null;
    recalculated_grades?: number | null;
}

// The grades a config applies to (calculated ones, where it is in force):
// counted (`dry_run`) or recalculated.
export interface GradeRecalcResult {
    grade_config_id: string;
    courses: number;
    grades: number;
    students: number;
    dry_run: boolean;
    updated_grades?: number;
    failed?: number;
    recalculated?: string;
    recalculated_by?: string | null;
}

// A curriculum's own configs (none until one is made) and the general one
// its courses take today without them (null: none).
export interface CurriculumGradeConfigs {
    curriculum_id: string;
    own: GradeConfigRead[];
    general: GradeConfigRead | null;
}

// A root course's own configs and the one it takes today without them: its
// curriculum's when one has started, else the general one.
export interface CourseGradeConfigs {
    course_id: string;
    curriculum_id: string | null;
    own: GradeConfigRead[];
    inherited: GradeConfigRead | null;
    inherited_from: "CURRICULUM" | "GENERAL" | null;
}
