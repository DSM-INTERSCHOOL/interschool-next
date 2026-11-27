// Type of a subject, a curriculum subject and a course: one list for the
// three (course-graph validates the same values).
export const SUBJECT_TYPE_OPTIONS = [
    { value: "MATERIA", label: "Materia" },
    { value: "SUBMATERIA", label: "Submateria" },
    { value: "HABILIDAD", label: "Habilidad" },
    { value: "EVALUACION_CONTINUA", label: "Evaluación continua" },
    { value: "ASPECTO", label: "Aspecto" },
    { value: "REGISTRO", label: "Registro" },
    { value: "BLOQUE", label: "Bloque" },
];

// The subject catalog's types: records aren't subjects (a record course uses
// its parent's subject), they're added from the group.
export const CATALOG_SUBJECT_TYPE_OPTIONS = SUBJECT_TYPE_OPTIONS.filter((option) => option.value !== "REGISTRO");

export const subjectTypeLabel = (type?: string | null) =>
    SUBJECT_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type ?? "—";
