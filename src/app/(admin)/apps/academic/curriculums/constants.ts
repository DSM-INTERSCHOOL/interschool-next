import { SelectOption } from "../hooks/useAcademicOptions";

export const CURRICULUMS_PATH = "/apps/academic/curriculums";

export const curriculumPath = (curriculumId: string) => `${CURRICULUMS_PATH}/${encodeURIComponent(curriculumId)}`;

export const CURRICULUM_STATUS_OPTIONS: SelectOption[] = [
    { value: "ACTIVO", label: "Activo" },
    { value: "INACTIVO", label: "Inactivo" },
];

export const statusBadgeClass = (status?: string | null) =>
    status === "ACTIVO" ? "badge-success" : status === "INACTIVO" ? "badge-error" : "badge-ghost";

// ---- Curriculum subjects ----------------------------------------------

export const CURRICULUM_SUBJECT_TYPE_OPTIONS: SelectOption[] = [
    { value: "MATERIA", label: "Materia" },
    { value: "SUBMATERIA", label: "Submateria" },
    { value: "BLOQUE", label: "Bloque" },
    { value: "REGISTRO", label: "Registro" },
    { value: "HABILIDAD", label: "Habilidad" },
    { value: "ASPECTO", label: "Aspecto" },
];

export const CURRICULUM_SUBJECT_AREA_OPTIONS: SelectOption[] = [
    { value: "CURRICULAR", label: "Curricular" },
    { value: "EXTRACURRICULAR", label: "Extracurricular" },
];

// How a subject aggregates its own grade (stored on the subject node).
export const SUBJECT_AGGREGATION_OPTIONS: SelectOption[] = [
    { value: "PROMEDIO", label: "Promedio" },
    { value: "SUMA", label: "Suma" },
];

// ---- Associations (parent → child) -------------------------------------

export const ASSOCIATION_TYPE_OPTIONS: SelectOption[] = [
    { value: "SUB_COURSE", label: "Sub-curso" },
    { value: "HABILIDAD", label: "Habilidades" },
    { value: "ASPECTO", label: "Aspecto" },
];

// How each child grade attribute rolls up into the parent.
export const RELATION_AGGREGATION_OPTIONS: SelectOption[] = [
    { value: "AVG", label: "Promedio" },
    { value: "SUM", label: "Suma" },
    { value: "MAX", label: "Máximo" },
    { value: "MIN", label: "Mínimo" },
    { value: "COPY", label: "Copiar" },
    { value: "CONCATENATE", label: "Concatenar" },
    { value: "WEIGHT", label: "Ponderación" },
];

export const GRADE_ATTRIBUTES = [
    { key: "mark", label: "Calificación" },
    { key: "absence", label: "Faltas" },
    { key: "behavior", label: "Comportamiento" },
    { key: "note", label: "Nota" },
    { key: "extra1", label: "Extra 1" },
    { key: "extra2", label: "Extra 2" },
    { key: "extra3", label: "Extra 3" },
] as const;

export const optionLabel = (options: SelectOption[], value?: string | null) =>
    value ? (options.find((option) => option.value === value)?.label ?? value) : "—";
