// Academic reports: core's datasets (reports/datasets/academic.grades) and
// report formats (reports/formats), printed by reports-api.

export type TermSelection = "SINGLE" | "ALL" | "BOTH";
export type ReportOutput = "PDF" | "XLSX" | "CSV";

export interface ReportColumn {
    field: string;
    label: string;
    default?: boolean;
    width?: number;
}

export interface AcademicReportOptions {
    terms: { selection: TermSelection; types: string[] | null };
    columns: ReportColumn[];
    layout: "STUDENT_TERMS" | "TERM_STUDENTS";
    group_by: string[];
    order_by: string[] | null;
    levels: "ROOT" | "ALL";
    teacher_roles: string[];
    page?: { orientation?: string };
}

export interface ReportFormat {
    id: number;
    code: string;
    name: string;
    description?: string | null;
    module: string;
    report_type: string;
    dataset: string | null;
    template: string;
    scope: Record<string, string[]>;
    is_default: boolean;
    /** a format of every school (school_id "*"), not only of this one */
    is_global?: boolean;
    status: string;
    output_formats: ReportOutput[];
    options: AcademicReportOptions;
}

export interface DatasetInfo {
    name: string;
    fields: Record<string, string>;
    default_options: AcademicReportOptions;
}

export interface AcademicReportFilters {
    academic_year_id: string;
    /** the campus (plantel) id: only its stages, programs and groups */
    campus_id?: string;
    academic_stage_id?: string;
    academic_program_id?: string;
    academic_modality_id?: string;
    program_year_id?: string;
    group_id?: string;
    course_id?: string;
    /** one acta: its course (a subject, a block or a sub-course), with course_id its subject's */
    acta_course_id?: string;
    teacher_id?: string;
    teacher_roles?: string[];
}

/**
 * "Incluir subcursos": an acta per sub-course (ROWS), a course with its
 * children as columns (COLUMNS) or a root course with its whole tree as
 * columns (TREE: every level and type, Excel only).
 */
export type SubcourseMode = "ROWS" | "COLUMNS" | "TREE";

export interface DatasetQuery {
    filters: AcademicReportFilters;
    format_code?: string | null;
    term?: string | null; // "ALL" or a term id
    /** several terms (printed as every one, only those) */
    terms?: string[] | null;
    columns?: string[] | null;
    /** null: the subjects only */
    subcourses?: SubcourseMode | null;
    /** how deep the sub-courses go (1 to 4) */
    max_level?: number;
    /** only the sub-courses of these types (subject_type; "SIN_TIPO": none) */
    subject_types?: string[] | null;
}

/** A column of an acta of a course with its children (shape COLUMNS), or a course of its tree (TREE). */
export interface SubcourseColumn {
    course_id: string;
    label: string;
    subject_type: string | null;
    /** TREE: its level, its parent (null: the root) and how many children it has */
    level?: number;
    parent_course_id?: string | null;
    children?: number;
}

export interface ReportTeacher {
    person_id: string;
    person_name: string | null;
    teacher_role: string;
    teacher_order: number;
}

export interface ReportTerm {
    term_id: string;
    description: string | null;
    order: number | null;
    type: string | null;
    status: "CERRADO" | "PROVISIONAL";
}

export interface ReportRow {
    number: number;
    person_id: string;
    legacy_person_id: string | null;
    student_name: string;
    course_id: string;
    course_name: string | null;
    term_id?: string;
    term_description?: string | null;
    term_status?: string;
    /** the student's specialty (block) in a divisible course's acta */
    specialty?: string | null;
    /** the student's own group (in a block's acta: students of every group) */
    student_group?: string | null;
    /** shape COLUMNS: the values of each child (by course) and the course's own */
    cells?: Record<string, Record<string, unknown>>;
    own?: Record<string, unknown>;
    [field: string]: unknown;
}

export interface ReportGroup {
    key: Record<string, string>;
    header: {
        academic_year_name?: string | null;
        academic_stage_name?: string | null;
        academic_program_name?: string | null;
        program_year_name?: string | null;
        group_id?: string | null;
        group_name?: string | null;
        root_course_id?: string;
        subject_name?: string | null;
        course_name?: string | null;
        teachers?: ReportTeacher[];
        /** a divisible course: each student takes it by a block (specialty, taller) */
        divisible?: boolean;
        /** a block's acta: its students of every group */
        is_block?: boolean;
        /** the acta's course (a subject, a block or a sub-course) and where it is in its tree */
        course_id?: string;
        level?: number;
        subject_type?: string | null;
        course_label?: string | null;
        course_path?: string | null;
        /** shape COLUMNS: its children, its columns */
        subcourses?: SubcourseColumn[];
    };
    terms: ReportTerm[];
    students: number;
    provisional: boolean;
    rows?: ReportRow[];
}

export interface Freshness {
    as_of: string | null;
    pending: number | null;
    recalc_pending: number | null;
    complete: boolean;
    error: string | null;
}

export interface AcademicDataset {
    dataset: string;
    format: { code: string; name: string; template: string; output_formats: ReportOutput[] } | null;
    term: string | null;
    /** several terms chosen (term "ALL", only these) */
    term_ids?: string[] | null;
    columns: ReportColumn[];
    layout: string;
    shape?: "LONG" | "PIVOT" | "COLUMNS" | "TREE";
    freshness: Freshness;
    groups: ReportGroup[];
}
