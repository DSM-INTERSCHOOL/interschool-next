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
    /** TERM_COLUMNS: a row per student, the terms as columns */
    layout: "STUDENT_TERMS" | "TERM_STUDENTS" | "TERM_COLUMNS";
    group_by: string[];
    order_by: string[] | null;
    levels: "ROOT" | "ALL";
    teacher_roles: string[];
    page?: { orientation?: string };
    /** TERM_COLUMNS: the average of the regular terms and the final (the final term's grade, else the average or empty) */
    average?: { show: boolean; label: string };
    final?: { show: boolean; label: string; fallback: "AVERAGE" | "NONE" };
    rounding?: { operation: "HALF_UP" | "HALF_DOWN" | "TRUNCATE"; decimals: number };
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
    /** what its formats can group by and order by, and its filters (a format's scope keys) */
    group_keys?: string[];
    order_keys?: string[];
    filters?: string[];
}

/** A format as it's created or changed (its options, any dataset's: checked and completed by core). */
export interface ReportFormatInput {
    code?: string;
    module: string;
    report_type: string;
    name: string;
    description?: string | null;
    dataset: string | null;
    template: string;
    scope: Record<string, string[]>;
    is_default: boolean;
    status: string;
    output_formats: ReportOutput[];
    printer?: string | null;
    options: Record<string, unknown>;
}

/** A format as the catalog lists it (with who and when). */
export interface ReportFormatRead extends Omit<ReportFormatInput, "code"> {
    id: number;
    code: string;
    school_id: string;
    is_global: boolean;
    /** one of the school's own with a global one's code: it replaces it in the school */
    replaces_global?: boolean;
    created?: string | null;
    created_by?: string | null;
    modified?: string | null;
    modified_by?: string | null;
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
    /** one student (a boleta) */
    person_id?: string;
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
    /** null: the subjects only (a boleta: NONE, without the format's sub-courses) */
    subcourses?: SubcourseMode | "NONE" | null;
    /** how deep the sub-courses go (1 to 4) */
    max_level?: number;
    /** only the sub-courses of these types (subject_type; "SIN_TIPO": none) */
    subject_types?: string[] | null;
    /** a concentrado or a boleta: how its subjects are grouped (null: the format's) */
    classifiers?: Classifier[] | null;
    /** a boleta's print date (YYYY-MM-DD): the terms published by then show their grades; null: now */
    as_of?: string | null;
    /** a boleta with every grade, its terms published or not (the date ignored) */
    ignore_publication?: boolean;
    /** a class list's empty grid: how many columns (0 to 40; null: the format's) */
    grid_columns?: number | null;
    /** a group's class list with its withdrawn students (bajas) too */
    include_withdrawn?: boolean;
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
    /** shape TERM_COLUMNS: each column's value (by its id), the failing ones and where each final comes from */
    values?: Record<string, unknown>;
    failed?: string[];
    final_source?: Record<string, "RECORD" | "COMPUTED">;
    [field: string]: unknown;
}

export interface ReportGroup {
    key: Record<string, string>;
    header: {
        /** the group's campus (plantel) */
        campus_id?: string | null;
        campus_name?: string | null;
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
    /** shape TERM_COLUMNS: the table's columns */
    columns?: TermColumn[];
    rows?: ReportRow[];
}

/** A column of an acta with the terms as columns: the titles over it (outer first) and its own. */
export interface TermColumn {
    id: string;
    kind: "TERM" | "AVERAGE" | "FINAL";
    term_id: string | null;
    /** null: the acta's course (with sub-courses as columns, its own grade) */
    course_id: string | null;
    field: string;
    own: boolean;
    text: boolean;
    label: string;
    groups: { id: string; name: string }[];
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
    shape?: "LONG" | "PIVOT" | "COLUMNS" | "TREE" | "TERM_COLUMNS";
    freshness: Freshness;
    groups: ReportGroup[];
}

// ---- Concentrados (dataset academic.concentrate)

/** The levels a concentrado groups the subjects by (outer first). */
export type Classifier = "ACADEMY" | "CATEGORY";
export type RoundingOperation = "HALF_UP" | "HALF_DOWN" | "TRUNCATE";

export interface RoundingRule {
    operation: RoundingOperation;
    decimals: number;
}

/** A concentrado format's options (report_format.options). */
export interface ConcentrateOptions {
    terms: { selection: TermSelection; types: string[] | null };
    group_by: string[];
    /** the levels offered, the ones chosen by default, and whether the user can't change them */
    classifiers: Classifier[];
    classifiers_default: Classifier[];
    classifiers_fixed: boolean;
    /** each level's average and the general one */
    rounding: Record<Classifier | "GENERAL", RoundingRule>;
    /** a group's (and the general) average: of its subjects or of its groups' averages */
    average_basis: "SUBJECTS" | "GROUPS";
    averages_from: "ROUNDED" | "RAW";
    only_in_aggregation: boolean;
    rank: "DENSE" | "STANDARD" | null;
    summary: ("AVERAGE" | "FAILED")[];
    subject_label: "KEY" | "NAME";
    layout: "STUDENT_TERMS" | "TERM_STUDENTS";
    order_by: "student_name" | "student_id";
    page?: { orientation?: string };
    /** what each subject shows (the grade always; `default`: shown unless taken out) */
    columns?: ConcentrateField[];
    /** whether the user can ask for the subjects' whole trees (Excel only) */
    tree_allowed?: boolean;
}

/** A field a concentrado's subject can show (the grade, the absences...). */
export interface ConcentrateField {
    field: "mark" | "absence" | "behavior" | "extra1" | "extra2" | "extra3";
    label: string;
    default?: boolean;
}

export interface ConcentrateGroupStep {
    /** SUBJECT: the subject over its fields' (or tree's) columns; with the trees, BLOCK (a taller),
     * COURSE (a course over its children) and OWN (a course's own grade: "Curso", "Materia") */
    level: Classifier | "SUBJECT" | "BLOCK" | "COURSE" | "OWN";
    id: string | null;
    name: string;
    order: number | null;
}

/** A column: a subject (or one of its fields), a group's average (after its
 * subjects), the general average or a field's total (the absences). */
export interface ConcentrateColumn {
    id: string;
    /** CHILD: a course of a subject's tree (subcourses TREE; it counts in nothing) */
    kind: "SUBJECT" | "AVERAGE" | "GENERAL" | "TOTAL" | "CHILD";
    course_id?: string;
    /** CHILD: how deep in its subject's tree (1: the subject's children) */
    depth?: number;
    /** a subject's (or a total's) field */
    field?: ConcentrateField["field"];
    label: string;
    name: string;
    level?: Classifier;
    subject_id?: string | null;
    /** the groups it's under, outer first (an average: those it averages) */
    groups: ConcentrateGroupStep[];
}

export interface ConcentrateCell {
    text: string;
    value: number | null;
    failed: boolean;
    /** an average: the failed subjects under it */
    failures?: number;
    /** a subject: whether the student takes it */
    enrolled?: boolean;
}

export type TermKind = "CAPTURADO" | "CALCULADO" | "FINAL";

export interface ConcentrateRow {
    person_id: string;
    number: number;
    student_name: string | null;
    legacy_person_id: string | null;
    /** the student's group (a block's sheet has students of every group) */
    student_group?: string | null;
    term_id: string;
    term_kind: TermKind;
    rank: number | null;
    failed: number;
    general: number | null;
    cells: Record<string, ConcentrateCell>;
}

export interface ConcentrateSummaryRow {
    kind: "AVERAGE" | "FAILED";
    label: string;
    term_id: string;
    cells: Record<string, { text: string; value: number | null }>;
    failed?: number;
}

export interface ConcentratePage {
    key: Record<string, string>;
    header: ReportGroup["header"] & {
        academic_modality_name?: string | null;
        academic_stage_id?: string | null;
        program_year_id?: string | null;
        /** a block's (taller's) sheet */
        is_block?: boolean;
        block_id?: string | null;
        block_name?: string | null;
    };
    terms: (ReportTerm & { kind: TermKind; is_final?: boolean | null })[];
    students: number;
    provisional: boolean;
    columns: ConcentrateColumn[];
    /** the header's levels over the columns' titles */
    header_levels?: number;
    rows?: ConcentrateRow[];
    summary?: ConcentrateSummaryRow[];
}

export interface ConcentrateDataset {
    dataset: string;
    format: { code: string; name: string; template: string; output_formats: ReportOutput[] } | null;
    term: string | null;
    term_ids?: string[] | null;
    classifiers: Classifier[];
    classifiers_offered: Classifier[];
    /** what each subject shows, and what the format offers */
    columns?: ConcentrateField[];
    columns_offered?: ConcentrateField[];
    /** the header's levels over the columns' titles (the classifiers and, with several fields, the subject) */
    header_levels?: number;
    /** TREE: the subjects' whole trees (printed only in Excel) */
    subcourses?: "TREE" | null;
    rounding: ConcentrateOptions["rounding"];
    average_basis: ConcentrateOptions["average_basis"];
    rank: ConcentrateOptions["rank"];
    layout: string;
    freshness: Freshness;
    groups: ConcentratePage[];
}

// ---------------------------------------------------------------------------
// Boletas (academic.report_card)

/** A boleta format's options (report_format.options). */
export interface ReportCardTermColumn {
    term_id: string;
    label: string;
    group?: string | null;
}

export interface ReportCardOptions {
    /** the terms filled: those published by the print date, or every one (all of them are columns) */
    publication: "PUBLISHED" | "ALL";
    /** the boleta's term columns, fixed, in order (a term by its key; group: a heading over
     * the consecutive columns that have it); null: every term of the stage */
    term_columns?: ReportCardTermColumn[] | null;
    classifiers: Classifier[];
    classifiers_default: Classifier[];
    classifiers_fixed: boolean;
    /** the sub-courses below each subject: how many levels (0: the subjects only) */
    max_level: number;
    max_level_fixed: boolean;
    subject_types: string[] | null;
    subject_label: "KEY" | "NAME";
    /** a sub-course with a classifier other than its subject's: below it, or in its own group */
    subcourse_sections?: "PARENT" | "OWN";
    /** what each term shows per subject (the grade always) */
    columns: ConcentrateField[];
    /** the final column: the final term's grade (published), else the average of the terms shown */
    final: { show: boolean; label: string; fallback: "AVERAGE" | "NONE" };
    averages: { section: boolean; general: boolean };
    rounding: Record<"FINAL" | "SECTION" | "GENERAL", RoundingRule>;
    only_in_aggregation: boolean;
    /** each term's comments, by subject (field null: none) */
    comments: { field: "feedback" | "note" | null; label: string };
    order_by: "student_name" | "student_id";
    page: {
        orientation: "PORTRAIT" | "LANDSCAPE";
        signatures: { label: string; name?: string | null }[];
        stub: boolean;
        subtitle?: string | null;
    };
}

export interface ReportCardTerm {
    term_id: string;
    description: string;
    order: number | null;
    type: string | null;
    kind: TermKind;
    is_final?: boolean | null;
    parent_term_id: string | null;
    publication_time: string | null;
    published: boolean;
    shown: boolean;
    status: "CERRADO" | "PROVISIONAL";
}

export interface ReportCardColumn {
    id: string;
    /** TERM: a term's grade (or field); FINAL: the final column; TOTAL: the absences' total */
    kind: "TERM" | "FINAL" | "TOTAL";
    term_id?: string | null;
    field: ConcentrateField["field"];
    label: string;
    term_kind?: TermKind;
    /** PARENT_TERM: a term over its sub-terms; TERM: a term over its fields */
    groups: { level: "PARENT_TERM" | "TERM"; id: string; name: string }[];
}

export interface ReportCardRow {
    kind: "SECTION" | "SUBJECT" | "COURSE" | "SECTION_AVERAGE" | "GENERAL_AVERAGE";
    label: string;
    depth: number;
    course_id?: string;
    subject_type?: string | null;
    level?: Classifier;
    counts?: boolean;
    cells: Record<
        string,
        { text: string; value: number | null; failed?: boolean; source?: "RECORD" | "COMPUTED" | null }
    >;
}

export interface ReportCard {
    key: { person: string; group: string | null };
    header: ReportGroup["header"] & {
        person_id: string;
        legacy_person_id?: string | null;
        student_name: string | null;
        number: number;
        student_group?: string | null;
        program_year_name?: string | null;
    };
    terms: ReportCardTerm[];
    provisional: boolean;
    columns: ReportCardColumn[];
    header_levels: number;
    rows?: ReportCardRow[];
    comments?: { term_id: string; description: string; items: { subject: string; text: string }[] }[];
    general?: { text: string; value: number | null } | null;
}

export interface ReportCardDataset {
    dataset: string;
    format: { code: string; name: string; template: string; output_formats: ReportOutput[] } | null;
    as_of: string;
    publication: ReportCardOptions["publication"];
    classifiers: Classifier[];
    classifiers_offered: Classifier[];
    columns: ConcentrateField[];
    columns_offered: ConcentrateField[];
    max_level: number;
    max_level_fixed: boolean;
    final: ReportCardOptions["final"];
    rounding: ReportCardOptions["rounding"];
    comments: ReportCardOptions["comments"];
    header_levels: number;
    freshness: Freshness;
    groups: ReportCard[];
}

// ---- Class lists (datasets academic.group_enrollment and
// academic.subject_enrollment): the students without grades, with an
// empty grid to fill by hand.

export interface ClassListOptions {
    grid_columns: number;
    page: { orientation: "PORTRAIT" | "LANDSCAPE" };
}

export interface ClassListRow {
    number: number;
    person_id: string;
    legacy_person_id?: string | null;
    student_name: string | null;
    /** a group's list */
    status?: string;
    withdrawn?: boolean;
    withdrawn_on?: string | null;
    /** a subject's list: a divisible course's specialty, a block's student group */
    specialty?: string | null;
    student_group?: string | null;
}

export interface ClassListGroup {
    key: Record<string, string | null>;
    header: ReportGroup["header"] & {
        academic_stage_id?: string | null;
        program_year_id?: string | null;
    };
    /** the active students (without the bajas) */
    students: number;
    /** a group's list: its bajas (when they're included) */
    withdrawn?: number;
    rows?: ClassListRow[];
}

export interface ClassListDataset {
    dataset: string;
    format: { code: string; name: string; template: string; output_formats: ReportOutput[] } | null;
    grid_columns: number;
    include_withdrawn?: boolean;
    freshness: Freshness | null;
    groups: ClassListGroup[];
}
