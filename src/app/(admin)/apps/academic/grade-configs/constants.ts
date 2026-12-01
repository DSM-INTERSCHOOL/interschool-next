import { SelectOption } from "../hooks/useAcademicOptions";
import { SUBJECT_TYPE_OPTIONS } from "../subjects/constants";
import { TERM_SCOPE_OPTIONS } from "../terms/constants";

export const GRADE_CONFIGS_PATH = "/apps/academic/grade-configs";

export const ROUNDING_OPTIONS: SelectOption[] = [
    { value: "HALF_UP", label: "Redondear (.5 hacia arriba)" },
    { value: "HALF_DOWN", label: "Redondear (.5 hacia abajo)" },
    { value: "TRUNCATE", label: "Truncar" },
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
];

export const SPECIAL_EFFECT_OPTIONS: SelectOption[] = [
    { value: "ZERO", label: "Cuenta como la mínima" },
    { value: "EXCLUDE", label: "No cuenta en el promedio" },
];

export const COURSE_TYPE_OPTIONS = SUBJECT_TYPE_OPTIONS;

// The calculated terms (a term's own grades aren't calculated).
export const TERM_RULE_TYPE_OPTIONS = TERM_SCOPE_OPTIONS.filter((option) => option.value !== "PERIODO");

export const labelOf = (options: SelectOption[], value?: string | null) =>
    value ? (options.find((option) => option.value === value)?.label ?? value) : "—";

const query = (params: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => value && search.set(key, value));
    const text = search.toString();
    return text ? `?${text}` : "";
};

export const gradeConfigsListPath = (stage?: string) => `${GRADE_CONFIGS_PATH}${query({ stage })}`;

// `from`: a config whose settings the new one starts with (a new version).
export const gradeConfigCreatePath = (stage?: string, from?: string) =>
    `${GRADE_CONFIGS_PATH}/create${query({ stage, from })}`;

export const gradeConfigEditPath = (gradeConfigId: string) =>
    `${GRADE_CONFIGS_PATH}/${encodeURIComponent(gradeConfigId)}`;

// "2024-08-01" -> "01/08/2024"
export const formatDate = (value?: string | null) => {
    const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : value || "—";
};
