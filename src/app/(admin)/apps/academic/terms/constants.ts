import { TermKey, TermRead } from "@/interfaces/ITerm";

import { SelectOption } from "../hooks/useAcademicOptions";

export const TERMS_PATH = "/apps/academic/terms";

// "YYYY-MM-DD HH:MM:SS" in local time, the format terms store.
export const nowText = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
};

// A term is open or closed by its dates alone: its capture window, from its
// opening to its closing time (the academic record follows them too). There
// is no status to set by hand.
export type TermDateStatus = "POR_ABRIR" | "ABIERTO" | "CERRADO" | "SIN_FECHAS";

export const TERM_DATE_STATUS: Record<TermDateStatus, { label: string; badge: string }> = {
    POR_ABRIR: { label: "Por abrir", badge: "badge-info" },
    ABIERTO: { label: "Abierto", badge: "badge-success" },
    CERRADO: { label: "Cerrado", badge: "badge-ghost" },
    SIN_FECHAS: { label: "Sin fechas", badge: "badge-warning" },
};

// Times as terms store them ("YYYY-MM-DD HH:MM:SS"), compared as text.
export const termDateStatus = (
    openingTime?: string | null,
    closingTime?: string | null,
    now: string = nowText(),
): TermDateStatus => {
    if (!openingTime || !closingTime) return "SIN_FECHAS";
    if (now < openingTime) return "POR_ABRIR";
    if (now > closingTime) return "CERRADO";
    return "ABIERTO";
};

// The type of a term. Ordinary terms and sub-terms are captured; result and
// final terms are calculated from other terms (their dependents), and a grade
// config's term rules are for them.
export const RESULT_TERM_TYPE = "RESULTADO";
export const FINAL_TERM_TYPE = "FINAL";
export const CALCULATED_TERM_TYPES = [RESULT_TERM_TYPE, FINAL_TERM_TYPE];

export const TERM_TYPE_OPTIONS: SelectOption[] = [
    { value: "ORDINARIO", label: "Ordinario" },
    { value: "SUB_PERIODO", label: "Subperiodo" },
    // captured after the final, for whoever failed it: an attempt of its own in the academic history
    { value: "EXTRAORDINARIO", label: "Extraordinario" },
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
    campusId: term.campus_id || null,
});

const query = (params: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => value && search.set(key, value));
    const text = search.toString();
    return text ? `?${text}` : "";
};

export const termsListPath = (year?: string, stage?: string) => `${TERMS_PATH}${query({ year, stage })}`;

export const termCreatePath = (year?: string, stage?: string, campus?: string) =>
    `${TERMS_PATH}/create${query({ year, stage, campus })}`;

// (?campus=: a campus's own term; none, the general one)
export const termEditPath = ({ academicYearId, academicStageId, termId, campusId }: TermKey) =>
    `${TERMS_PATH}/${encodeURIComponent(termId)}${query({
        year: academicYearId,
        stage: academicStageId,
        campus: campusId ?? undefined,
    })}`;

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
