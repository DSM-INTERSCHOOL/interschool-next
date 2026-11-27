import { TermKey, TermRead } from "@/interfaces/ITerm";

import { SelectOption } from "../hooks/useAcademicOptions";

export const TERMS_PATH = "/apps/academic/terms";

export const TERM_STATUS_OPTIONS: SelectOption[] = [
    { value: "ABIERTO", label: "Abierto" },
    { value: "CERRADO", label: "Cerrado" },
];

export const TERM_TYPE_OPTIONS: SelectOption[] = [
    { value: "ORDINARIO", label: "Ordinario" },
    { value: "FINAL", label: "Final" },
];

// The term levels of the grade rounding config.
export const TERM_SCOPE_OPTIONS: SelectOption[] = [
    { value: "PERIODO", label: "Periodo" },
    { value: "SUB_PERIODO", label: "Subperiodo" },
    { value: "PROMEDIO_INTERMEDIO", label: "Promedio intermedio" },
    { value: "PROMEDIO_FINAL", label: "Promedio final" },
];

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
