// A formula of the catalog (course-graph `Formula`): result terms in FORMULA
// mode take one to calculate their grades.
export interface FormulaTermRef {
    academic_year_id: string;
    academic_stage_id: string;
    term_id: string;
    description?: string | null;
}

export interface FormulaRead {
    formula_id: string;
    name: string;
    description?: string | null;
    expression: string;
    // The fields it gives (C, F, D, E1, E2, E3, N, R) and the subjects it reads.
    outputs?: string[];
    external_subjects?: string[];
    created?: string | null;
    created_by?: string | null;
    modified?: string | null;
    modified_by?: string | null;
    // The terms that use it.
    terms: FormulaTermRef[];
}

export interface FormulaFields {
    name: string;
    description?: string | null;
    expression: string;
    person_id?: string | null;
}

export interface FormulaCreate extends FormulaFields {
    formula_id: string;
}

export interface FormulaErrorInfo {
    message: string;
    position?: number | null;
    line?: number | null;
}

export interface FormulaReference {
    subject: string | null;
    field: string;
    term?: string;
    term_from?: string;
    term_to?: string;
}

export interface FormulaValidation {
    valid: boolean;
    error: FormulaErrorInfo | null;
    outputs?: string[];
    external_subjects?: string[];
    references?: FormulaReference[];
}

export interface FormulaHelp {
    fields: { code: string; attribute: string }[];
    functions: { name: string; syntax: string; description: string }[];
    operators?: { symbol: string; description: string }[];
    // the course's values a formula reads with @ (@grupo, @grado...)
    attributes?: { name: string; description: string }[];
    roundings: string[];
}

export type FormulaValue = number | string | boolean | null;

export interface FormulaPreviewCourse {
    course_id: string;
    root_id: string;
    subject_id?: string | null;
    name?: string | null;
    group_id?: string | null;
    academic_stage_id?: string | null;
    is_root: boolean;
    has_grades: boolean;
    parent_id?: string | null;
    record_number?: number | string | null;
    outputs: Record<string, FormulaValue>;
    variables: Record<string, FormulaValue>;
    reads: { ref: string; course_id?: string | null; value: FormulaValue }[];
    error: FormulaErrorInfo | null;
}

export interface FormulaPreview {
    outputs: string[];
    courses: FormulaPreviewCourse[];
}

export interface TermRecalcResult {
    term_id: string;
    courses: number;
    students: number;
    evaluated: number;
    dry_run: boolean;
    saved?: number;
    failed?: number;
    errors?: { course_id: string; person_id: string; message: string; cleared?: boolean }[];
}

export interface FormulaRecalcResult {
    formula_id: string;
    dry_run: boolean;
    terms: TermRecalcResult[];
    evaluated: number;
    saved: number;
    failed: number;
}
