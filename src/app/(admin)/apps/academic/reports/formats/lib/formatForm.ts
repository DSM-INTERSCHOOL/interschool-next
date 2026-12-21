import { ReportFormatInput, ReportFormatRead, ReportOutput } from "@/interfaces/IAcademicReport";

import { SelectOption } from "../../../hooks/useAcademicOptions";

export const REPORT_FORMATS_PATH = "/apps/academic/reports/formats";
export const MODULE = "ACADEMICO";

// The academic report types: the dataset each one reads and its template in
// reports-api (a new format starts with them).
export const REPORT_TYPES: { value: string; label: string; dataset: string; template: string }[] = [
    {
        value: "ACTA_CALIFICACION",
        label: "Acta de calificaciones",
        dataset: "academic.grades",
        template: "academic/actas/ActaGenerica",
    },
    {
        value: "CONCENTRADO",
        label: "Concentrado de calificaciones",
        dataset: "academic.concentrate",
        template: "academic/concentrados/ConcentradoGeneral",
    },
    {
        value: "BOLETA",
        label: "Boleta de calificaciones",
        dataset: "academic.report_card",
        template: "academic/boletas/BoletaGenerica",
    },
    {
        value: "INSCRIPCION_GRUPO",
        label: "Lista por grupo (inscripción a grupo)",
        dataset: "academic.group_enrollment",
        template: "academic/listas/ListaGenerica",
    },
    {
        value: "INSCRIPCION_MATERIA",
        label: "Lista por materia (inscripción a materia)",
        dataset: "academic.subject_enrollment",
        template: "academic/listas/ListaGenerica",
    },
];

// The class lists' datasets (their options: the grid's columns and the page).
export const CLASS_LIST_DATASETS = ["academic.group_enrollment", "academic.subject_enrollment"];

export const reportTypeLabel = (value: string) => REPORT_TYPES.find((type) => type.value === value)?.label ?? value;

export const OUTPUTS: { value: ReportOutput; label: string }[] = [
    { value: "PDF", label: "PDF" },
    { value: "XLSX", label: "Excel" },
    { value: "CSV", label: "CSV" },
];

export const STATUS_OPTIONS: SelectOption[] = [
    { value: "ACTIVO", label: "Activo" },
    { value: "INACTIVO", label: "Inactivo (no se ofrece)" },
];

export const TERM_SELECTION_OPTIONS: SelectOption[] = [
    { value: "BOTH", label: "El usuario elige uno, varios o todos" },
    { value: "SINGLE", label: "Siempre un periodo" },
    { value: "ALL", label: "Siempre todos los periodos" },
];

export const LAYOUT_OPTIONS: SelectOption[] = [
    { value: "STUDENT_TERMS", label: "Cada alumno con sus periodos debajo" },
    { value: "TERM_STUDENTS", label: "Cada periodo con sus alumnos debajo" },
];

// An acta's: also a row per student with the terms as columns (as a boleta).
export const ACTA_LAYOUT_OPTIONS: SelectOption[] = [
    ...LAYOUT_OPTIONS,
    { value: "TERM_COLUMNS", label: "Un renglón por alumno, los periodos en columnas" },
];

export const ACTA_FINAL_FALLBACK_OPTIONS: SelectOption[] = [
    { value: "AVERAGE", label: "El promedio de los periodos" },
    { value: "NONE", label: "Vacía" },
];

export const ORIENTATION_OPTIONS: SelectOption[] = [
    { value: "PORTRAIT", label: "Vertical" },
    { value: "LANDSCAPE", label: "Horizontal" },
];

export const LEVELS_OPTIONS: SelectOption[] = [
    { value: "ROOT", label: "Solo las materias" },
    { value: "ALL", label: "Las materias con sus sub-cursos" },
];

export const TEACHER_ROLE_OPTIONS: SelectOption[] = [
    { value: "TITULAR", label: "Titular" },
    { value: "ADJUNTO", label: "Adjunto" },
    { value: "ASISTENTE", label: "Asistente" },
];

// A concentrado's grouping of the subjects: the levels offered, outer first.
export const CLASSIFIER_LABELS: Record<string, string> = { ACADEMY: "Academia", CATEGORY: "Categoría" };
export const CLASSIFIER_SETS: { value: string; label: string; levels: string[] }[] = [
    { value: "ACADEMY,CATEGORY", label: "Academia › Categoría", levels: ["ACADEMY", "CATEGORY"] },
    { value: "CATEGORY,ACADEMY", label: "Categoría › Academia", levels: ["CATEGORY", "ACADEMY"] },
    { value: "ACADEMY", label: "Solo Academia", levels: ["ACADEMY"] },
    { value: "CATEGORY", label: "Solo Categoría", levels: ["CATEGORY"] },
    { value: "", label: "Sin agrupar (solo el promedio general)", levels: [] },
];

export const BASIS_OPTIONS: SelectOption[] = [
    { value: "SUBJECTS", label: "Promedio de todas las materias" },
    { value: "GROUPS", label: "Promedio de los promedios de cada grupo (del primer nivel)" },
];

export const AVERAGES_FROM_OPTIONS: SelectOption[] = [
    { value: "ROUNDED", label: "Como se muestran (redondeados)" },
    { value: "RAW", label: "Sin redondear" },
];

// "": without the place column
export const RANK_OPTIONS: SelectOption[] = [
    { value: "DENSE", label: "Empates comparten lugar, sin saltos (1, 1, 2)" },
    { value: "STANDARD", label: "Empates comparten lugar, con saltos (1, 1, 3)" },
];

export const SUMMARY_OPTIONS: SelectOption[] = [
    { value: "AVERAGE", label: "Promedio de cada columna" },
    { value: "FAILED", label: "Reprobados de cada columna" },
];

export const SUBJECT_LABEL_OPTIONS: SelectOption[] = [
    { value: "KEY", label: "La etiqueta de la materia (o su clave, si no tiene)" },
    { value: "NAME", label: "El nombre de la materia" },
];

// a boleta's sub-course with a classifier other than its subject's
export const SUBCOURSE_SECTION_OPTIONS: SelectOption[] = [
    { value: "PARENT", label: "Debajo de su materia" },
    { value: "OWN", label: "En el grupo de su propia categoría (sin contar en promedios)" },
];

export const ORDER_STUDENTS_OPTIONS: SelectOption[] = [
    { value: "student_name", label: "Nombre del alumno" },
    { value: "student_id", label: "Folio" },
];

export const DECIMALS_OPTIONS: SelectOption[] = [0, 1, 2, 3, 4].map((value) => ({
    value: String(value),
    label: String(value),
}));

// The scope's keys the screen sets (where a format applies; none: everywhere).
export const SCOPE_KEYS = ["academic_stage_id", "academic_program_id"] as const;

export type FormatForm = ReportFormatInput & { code: string };

export const emptyForm = (reportType = REPORT_TYPES[0].value): FormatForm => {
    const type = REPORT_TYPES.find((item) => item.value === reportType) ?? REPORT_TYPES[0];
    return {
        code: "",
        module: MODULE,
        report_type: type.value,
        name: "",
        description: "",
        dataset: type.dataset,
        template: type.template,
        scope: {},
        is_default: false,
        status: "ACTIVO",
        output_formats: ["PDF", "XLSX", "CSV"],
        printer: "",
        options: {},
    };
};

export const fromRead = (format: ReportFormatRead): FormatForm => ({
    code: format.code,
    module: format.module,
    report_type: format.report_type,
    name: format.name,
    description: format.description ?? "",
    dataset: format.dataset,
    template: format.template,
    scope: format.scope ?? {},
    is_default: format.is_default,
    status: format.status,
    output_formats: format.output_formats,
    printer: format.printer ?? "",
    options: format.options ?? {},
});

// What's sent: empty texts as null, the scope without empty keys.
export const toInput = (form: FormatForm): ReportFormatInput => ({
    ...form,
    code: form.code.trim(),
    name: form.name.trim(),
    description: form.description?.trim() || null,
    printer: form.printer?.trim() || null,
    template: form.template.trim(),
    scope: Object.fromEntries(Object.entries(form.scope).filter(([, values]) => values.length > 0)),
});

export const checkForm = (form: FormatForm): string | null => {
    if (!/^[A-Za-z0-9_.-]{1,60}$/.test(form.code.trim()))
        return "La clave lleva de 1 a 60 letras, números, '_', '-' o '.' (sin espacios)";
    if (!form.name.trim()) return "Escribe el nombre del formato";
    if (!form.template.trim()) return "Indica la plantilla";
    if (form.output_formats.length === 0) return "Elige al menos una salida (PDF, Excel o CSV)";
    return null;
};

const query = (params: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => value && search.set(key, value));
    const text = search.toString();
    return text ? `?${text}` : "";
};

// `from`: a format to start from; `customize`: with its code, the school's
// own version of a global format (it replaces it in the school).
export const formatCreatePath = (options: { from?: string; customize?: boolean } = {}) =>
    `${REPORT_FORMATS_PATH}/create${query({ from: options.from, customize: options.customize ? "1" : undefined })}`;

export const formatEditPath = (code: string) => `${REPORT_FORMATS_PATH}/${encodeURIComponent(code)}`;

// "2026-12-08T13:00:00+00:00" -> "08/12/2026 07:00" (local)
export const formatWhen = (value?: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
};
