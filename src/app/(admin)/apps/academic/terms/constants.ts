import { TermKey, TermRead } from "@/interfaces/ITerm";

import { SelectOption } from "../hooks/useAcademicOptions";

export const TERMS_PATH = "/apps/academic/terms";

export const TERM_STATUS_OPTIONS: SelectOption[] = [
    { value: "ABIERTO", label: "Abierto" },
    { value: "CERRADO", label: "Cerrado" },
];

// The type of a term. Ordinary terms and sub-terms are captured; result and
// final terms are calculated from other terms (their dependents), and a grade
// config's term rules are for them.
export const RESULT_TERM_TYPE = "RESULTADO";
export const FINAL_TERM_TYPE = "FINAL";
export const CALCULATED_TERM_TYPES = [RESULT_TERM_TYPE, FINAL_TERM_TYPE];

export const TERM_TYPE_OPTIONS: SelectOption[] = [
    { value: "ORDINARIO", label: "Ordinario" },
    { value: "SUB_PERIODO", label: "Subperiodo" },
    { value: RESULT_TERM_TYPE, label: "Periodo resultado" },
    { value: FINAL_TERM_TYPE, label: "Final" },
];

// How a calculated term gets its grades.
export const CALCULATION_MODE_OPTIONS: SelectOption[] = [{ value: "FORMULA", label: "Con una fórmula" }];

export const isCalculatedType = (type?: string | null) => !!type && CALCULATED_TERM_TYPES.includes(type);

// The types of a term created as a dependent (captured).
export const CAPTURED_TERM_TYPE_OPTIONS = TERM_TYPE_OPTIONS.filter((option) => !isCalculatedType(option.value));

// Term keys are captured as numbers ("1", "12").
export const onlyDigits = (value: string) => value.replace(/\D/g, "");

export const optionLabel = (options: SelectOption[], value?: string | null) =>
    value ? (options.find((option) => option.value === value)?.label ?? value) : "—";

export const termKeyOf = (term: TermRead): TermKey => ({
    academicYearId: term.academic_year_id,
    academicStageId: term.academic_stage_id,
    termId: term.term_id,
});

const query = (params: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => value && search.set(key, value));
    const text = search.toString();
    return text ? `?${text}` : "";
};

export const termsListPath = (year?: string, stage?: string) => `${TERMS_PATH}${query({ year, stage })}`;

export const termCreatePath = (year?: string, stage?: string) => `${TERMS_PATH}/create${query({ year, stage })}`;

export const termEditPath = ({ academicYearId, academicStageId, termId }: TermKey) =>
    `${TERMS_PATH}/${encodeURIComponent(termId)}${query({ year: academicYearId, stage: academicStageId })}`;

// The API stores "YYYY-MM-DD HH:MM:SS"; <input type="datetime-local"> uses
// "YYYY-MM-DDTHH:MM".
export const toDateTimeInput = (value?: string | null) => (value ? value.replace(" ", "T").slice(0, 16) : "");

export const fromDateTimeInput = (value: string) => (value ? `${value.replace("T", " ")}:00` : "");

export const toDateInput = (value?: string | null) => (value ? value.slice(0, 10) : "");

// "2023-09-08 09:00:00" -> "08/09/2023 09:00"
export const formatDateTime = (value?: string | null) => {
    const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}` : value || "—";
};
