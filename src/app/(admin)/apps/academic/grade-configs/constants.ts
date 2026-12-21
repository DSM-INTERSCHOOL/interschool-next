import { SelectOption } from "../hooks/useAcademicOptions";
import { SUBJECT_TYPE_OPTIONS } from "../subjects/constants";
import { TERM_TYPE_OPTIONS, isCalculatedType } from "../terms/constants";

export const GRADE_CONFIGS_PATH = "/apps/academic/grade-configs";

export const ROUNDING_OPTIONS: SelectOption[] = [
    { value: "HALF_UP", label: "Redondear (.5 hacia arriba)" },
    { value: "HALF_DOWN", label: "Redondear (.5 hacia abajo)" },
    { value: "TRUNCATE", label: "Truncar" },
];

// "": as any other grade.
export const FAILING_ROUNDING_OPTIONS: SelectOption[] = [
    { value: "", label: "Igual que las demás" },
    { value: "FLOOR", label: "Floor" },
    { value: "TRUNCAR", label: "Truncar" },
    { value: "MAXIMA_REPROBATORIA", label: "Máxima reprobatoria" },
    { value: "CALIFICACION_MINIMA", label: "Calificación mínima" },
    { value: "CONSTANTE", label: "Valor fijo" },
];

// What each option does (for its help), with an example on a scale of 0 to
// 10 that passes with 6.
export const FAILING_ROUNDING_HELP: { label: string; text: string; example: string }[] = [
    {
        label: "Igual que las demás",
        text: "Se redondea como cualquier otra calificación, con el redondeo y los decimales de arriba. Puede llegar a aprobar.",
        example: "5.96 → 6.0 (redondeando .5 hacia arriba a 1 decimal)",
    },
    {
        label: "Floor",
        text: "Baja al entero inmediato inferior, sin importar los decimales.",
        example: "4.9 → 4 · 5.96 → 5",
    },
    {
        label: "Truncar",
        text: "Corta los decimales que sobran, a los decimales del redondeo de arriba (sin redondear).",
        example: "4.87 → 4.8 con 1 decimal · 4.87 → 4 con 0",
    },
    {
        label: "Máxima reprobatoria",
        text: "Pone el entero inmediato inferior a la mínima aprobatoria, a cualquier reprobada.",
        example: "0.2 → 5 · 5.96 → 5 (aprueba con 6); con 6.5 sería 6",
    },
    {
        label: "Calificación mínima",
        text: "Pone la calificación mínima de la escala.",
        example: "4.8 → 0",
    },
    {
        label: "Valor fijo",
        text: "Pone el valor indicado en lugar de la calificación calculada: un número de la escala o el código de una marca especial de esta configuración, que cuenta como su efecto (cero o no cuenta).",
        example: "4.8 → RR",
    },
];

export const CAPTURE_OPTIONS: SelectOption[] = [
    { value: "NUMERIC", label: "Números" },
    { value: "LETTER", label: "Letras" },
];

export const DISPLAY_OPTIONS: SelectOption[] = [
    { value: "NUMERIC", label: "Número" },
    { value: "LETTER", label: "Letra" },
    { value: "BOTH", label: "Número y letra" },
];

export const AVERAGE_MODE_OPTIONS: SelectOption[] = [
    { value: "TOTAL", label: "Total: entre todos los sub-periodos" },
    { value: "INCREMENTAL", label: "Incremental: entre los ya calificados" },
    { value: "COMPLETE", label: "Completo: cuando todos tienen calificación" },
];

export const SPECIAL_EFFECT_OPTIONS: SelectOption[] = [
    { value: "ZERO", label: "Cuenta como la mínima" },
    { value: "EXCLUDE", label: "No cuenta en el promedio" },
];

export const COURSE_TYPE_OPTIONS = SUBJECT_TYPE_OPTIONS;

// The types of calculated terms (result and final): a captured term's grades
// aren't calculated.
export const TERM_RULE_TYPE_OPTIONS = TERM_TYPE_OPTIONS.filter((option) => isCalculatedType(option.value));

export const labelOf = (options: SelectOption[], value?: string | null) =>
    value ? (options.find((option) => option.value === value)?.label ?? value) : "—";

const query = (params: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => value && search.set(key, value));
    const text = search.toString();
    return text ? `?${text}` : "";
};

export const gradeConfigsListPath = (stage?: string) => `${GRADE_CONFIGS_PATH}${query({ stage })}`;

// `from`: a config whose settings the new one starts with (a new version, or
// the copy of the inherited config for a curriculum or course).
// `curriculum` / `course`: a curriculum's / root course's config.
export const gradeConfigCreatePath = (options: {
    stage?: string;
    from?: string;
    curriculum?: string;
    course?: string;
}) => `${GRADE_CONFIGS_PATH}/create${query(options)}`;

// The grade config of a root course (a subject of a group in a year).
export const courseGradeConfigPath = (courseId: string) =>
    `${GRADE_CONFIGS_PATH}/course/${encodeURIComponent(courseId)}`;

export const gradeConfigEditPath = (gradeConfigId: string) =>
    `${GRADE_CONFIGS_PATH}/${encodeURIComponent(gradeConfigId)}`;

// "2024-08-01" -> "01/08/2024"
export const formatDate = (value?: string | null) => {
    const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : value || "—";
};
