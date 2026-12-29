import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";

// The student's academic history (core, the legacy HistorialAcademico): the
// final result of each curriculum subject. A consolidation copies the
// record's final results into it (the FINAL term is the ordinary attempt,
// each EXTRAORDINARIO term one more); it can be captured and edited by hand.
// What is edited by hand a consolidation leaves as it is.

export type AttemptType = "ORDINARIO" | "EXTRAORDINARIO" | "REVALIDACION" | "EQUIVALENCIA";
export type HistoryStatus = "APROBADA" | "REPROBADA";

export const ATTEMPT_TYPE_OPTIONS: { value: AttemptType; label: string }[] = [
    { value: "ORDINARIO", label: "Ordinario" },
    { value: "EXTRAORDINARIO", label: "Extraordinario" },
    { value: "REVALIDACION", label: "Revalidación" },
    { value: "EQUIVALENCIA", label: "Equivalencia" },
];

export const attemptTypeLabel = (value?: string | null) =>
    ATTEMPT_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? value ?? "";

// What an attempt and a history row have in common (and can be set by hand).
export interface HistoryValues {
    academic_year_name?: string | null;
    academic_stage_id?: string | null;
    academic_stage_name?: string | null;
    academic_program_id?: string | null;
    academic_program_name?: string | null;
    program_year_id?: string | null;
    program_year_name?: string | null;
    group_id?: string | null;
    group_name?: string | null;
    curriculum_name?: string | null;
    curriculum_official_key?: string | null;
    subject_name?: string | null;
    official_subject_id?: string | null;
    official_subject_name?: string | null;
    credits?: number | null;
    total_hours?: number | null;
    mark?: number | null;
    display?: string | null;
    special_mark?: string | null;
    min_passed_grade?: number | null;
    max_grade?: number | null;
    status?: HistoryStatus | null;
    obtained_date?: string | null;
    revalidation_number?: string | null;
    revalidation_institution?: string | null;
    certificate_note?: string | null;
}

export interface HistoryAttempt extends HistoryValues {
    id: number;
    person_id: string;
    curriculum_id: string;
    subject_id: string;
    academic_year_id: string;
    attempt_type: AttemptType;
    term_id: string; // "" when captured by hand
    source: "CONSOLIDACION" | "MANUAL";
    course_id?: string | null;
    note?: string | null;
    voided: boolean;
    edited: boolean;
    created: string;
    created_by?: string | null;
    modified: string;
    modified_by?: string | null;
}

export interface HistoryEntry extends HistoryValues {
    id: number;
    person_id: string;
    curriculum_id: string;
    subject_id: string;
    attempt_id: number | null;
    attempts: number;
    approval_mode: AttemptType | null;
    academic_year_id: string | null;
    edited: boolean;
    modified: string;
    modified_by?: string | null;
}

export interface PersonHistory {
    person_id: string;
    history: HistoryEntry[];
    attempts: HistoryAttempt[];
}

export interface HistoryChange {
    id: number;
    person_id: string;
    entity: "ATTEMPT" | "HISTORY";
    entity_id: number;
    change: "INSERT" | "UPDATE" | "DELETE" | "VOID" | "RESTORE" | "RECALCULATE";
    source: "CONSOLIDACION" | "MANUAL";
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    reason: string | null;
    changed_by: string | null;
    changed_at: string;
}

export interface ConsolidationRequest {
    academic_year_id: string;
    group_id?: string | null;
    person_id?: string | null;
    dry_run: boolean;
}

export interface ConsolidationReport {
    dry_run: boolean;
    students: number;
    attempts_created: number;
    attempts_updated: number;
    attempts_deleted: number;
    attempts_unchanged: number;
    edited_kept: number;
    history_created: number;
    history_updated: number;
    history_deleted: number;
    history_edited_kept: number;
}

export interface AttemptCreate extends HistoryValues {
    curriculum_id: string;
    subject_id: string;
    academic_year_id: string;
    attempt_type: AttemptType;
    note?: string | null;
    reason?: string | null;
}

const base = () => `/${getOrgConfig().schoolId}/academic-history`;

export const consolidateHistory = async (request: ConsolidationRequest): Promise<ConsolidationReport> => {
    // a whole year can take a while
    const response = await api.post<ConsolidationReport>(`${base()}/consolidate`, request, {
        timeout: 10 * 60 * 1000,
    });
    return response.data;
};

export const getPersonHistory = async (personId: string): Promise<PersonHistory> => {
    const response = await api.get<PersonHistory>(`${base()}/persons/${encodeURIComponent(personId)}`);
    return response.data;
};

export const addAttempt = async (personId: string, data: AttemptCreate): Promise<HistoryAttempt> => {
    const response = await api.post<HistoryAttempt>(`${base()}/persons/${encodeURIComponent(personId)}/attempts`, data);
    return response.data;
};

export const editAttempt = async (
    attemptId: number,
    data: HistoryValues & { note?: string | null; reason: string },
): Promise<HistoryAttempt> => {
    const response = await api.patch<HistoryAttempt>(`${base()}/attempts/${attemptId}`, data);
    return response.data;
};

export const voidAttempt = async (attemptId: number, reason: string): Promise<HistoryAttempt> => {
    const response = await api.post<HistoryAttempt>(`${base()}/attempts/${attemptId}/void`, { reason });
    return response.data;
};

export const restoreAttempt = async (attemptId: number, reason: string): Promise<HistoryAttempt> => {
    const response = await api.post<HistoryAttempt>(`${base()}/attempts/${attemptId}/restore`, { reason });
    return response.data;
};

export const editHistoryEntry = async (
    historyId: number,
    data: HistoryValues & { academic_year_id?: string | null; approval_mode?: AttemptType | null; reason: string },
): Promise<HistoryEntry> => {
    const response = await api.patch<HistoryEntry>(`${base()}/entries/${historyId}`, data);
    return response.data;
};

export const recalculateHistoryEntry = async (historyId: number, reason: string) => {
    const response = await api.post(`${base()}/entries/${historyId}/recalculate`, { reason });
    return response.data as { id: number; result: string };
};

export const getHistoryChanges = async (personId?: string): Promise<HistoryChange[]> => {
    const response = await api.get<HistoryChange[]>(`${base()}/changes`, {
        params: personId ? { person_id: personId } : undefined,
    });
    return response.data;
};
