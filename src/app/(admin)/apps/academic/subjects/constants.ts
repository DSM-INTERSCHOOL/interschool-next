// Values in the course-graph data first, then the remaining ones the legacy
// screen offered.
export const SUBJECT_TYPE_OPTIONS = [
    { value: "MATERIA", label: "Materia" },
    { value: "SUBMATERIA", label: "Submateria" },
    { value: "BLOQUE", label: "Bloque" },
    { value: "EVALUACION_CONTINUA", label: "Evaluación continua" },
    { value: "RECORD", label: "Récord" },
    { value: "HABILIDAD", label: "Habilidad" },
    { value: "ASPECTO", label: "Aspecto" },
];

export const subjectTypeLabel = (type?: string | null) =>
    SUBJECT_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type ?? "—";
