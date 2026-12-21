import { SelectOption } from "../hooks/useAcademicOptions";

export const CURRICULUMS_PATH = "/apps/academic/curriculums";

export const curriculumPath = (curriculumId: string) => `${CURRICULUMS_PATH}/${encodeURIComponent(curriculumId)}`;

// Where the curriculum is defined, its grade config included.
export const curriculumEditPath = (curriculumId: string) => `${curriculumPath(curriculumId)}/edit`;

export const CURRICULUM_STATUS_OPTIONS: SelectOption[] = [
    { value: "ACTIVO", label: "Activo" },
    { value: "INACTIVO", label: "Inactivo" },
];

export const statusBadgeClass = (status?: string | null) =>
    status === "ACTIVO" ? "badge-success" : status === "INACTIVO" ? "badge-error" : "badge-ghost";

// ---- Curriculum subjects ----------------------------------------------

// The curriculum subject type uses the subject types (subjects/constants).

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

// The association type isn't shown: it follows the child's type, a REGISTRO
// child hangs as REGISTRO and any other one as SUB_CURSO (course-graph
// applies the same rule and overrides what's sent). Informative only: grades
// roll up by the relation's attributes, not by it.
export const associationTypeFor = (childType?: string | null) => (childType === "REGISTRO" ? "REGISTRO" : "SUB_CURSO");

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
    { key: "behavior", label: "Disciplina" },
    { key: "note", label: "Nota" },
    { key: "feedback", label: "Retroalimentación" },
    { key: "extra1", label: "Extra 1" },
    { key: "extra2", label: "Extra 2" },
    { key: "extra3", label: "Extra 3" },
] as const;

export const optionLabel = (options: SelectOption[], value?: string | null) =>
    value ? (options.find((option) => option.value === value)?.label ?? value) : "—";
