import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";

// The academic record (core): the flat history of grades, kept from
// course-graph. Closing a scope (year, and group, course or student) fixes
// its rows; reopening lets the changes of the graph reach them again.

export type RecordScope = "ROOTS" | "FULL";

export interface ClosingIssue {
    type: string; // RECALC_PENDING | RECALC_FAILED | MISSING_GRADE | NO_SCALE
    person_id?: string;
    course_id?: string;
    subject_id?: string;
    term_id?: string;
    message: string;
}

export interface ClosingReport {
    dry_run: boolean;
    status: "VISTA_PREVIA" | "CERRADO" | "BLOQUEADO";
    closing_id: number | null;
    students: number;
    created: number;
    updated: number;
    deleted: number;
    unchanged: number;
    blocking: ClosingIssue[];
    warnings: ClosingIssue[];
}

export interface ClosingRequest {
    academic_year_id: string;
    group_id?: string | null;
    course_id?: string | null;
    person_id?: string | null;
    scope: RecordScope;
    dry_run: boolean;
    force?: boolean;
}

export interface Closing {
    id: number;
    academic_year_id: string;
    group_id: string | null;
    course_id: string | null;
    person_id: string | null;
    scope: RecordScope;
    mode: string;
    status: "CERRADO" | "REABIERTO";
    students: number;
    rows_created: number;
    rows_updated: number;
    rows_deleted: number;
    created_by: string | null;
    created: string;
    reopened_by: string | null;
    reopened_at: string | null;
    reopen_reason: string | null;
}

const base = () => `/${getOrgConfig().schoolId}/academic-records`;

// Closes the scope, or (dry_run) says what closing it would do.
export const closeAcademicRecords = async (request: ClosingRequest): Promise<ClosingReport> => {
    // a whole year can take a while
    const response = await api.post<ClosingReport>(`${base()}/closings`, request, { timeout: 10 * 60 * 1000 });
    return response.data;
};

export const getClosings = async (academicYearId?: string): Promise<Closing[]> => {
    const response = await api.get<Closing[]>(`${base()}/closings`, {
        params: academicYearId ? { academic_year_id: academicYearId } : undefined,
    });
    return response.data;
};

export const reopenClosing = async (closingId: number, reason: string) => {
    const response = await api.post(`${base()}/closings/${closingId}/reopen`, { reason });
    return response.data as { closing_id: number; status: string; rows: number; students: number };
};

// The reconciliation of a year with the graph: it runs in the background
// (course-graph) and queues to sync the students whose record differs.
export interface Reconciliation {
    school_id: string;
    academic_year_id: string;
    status: "EN_COLA" | "EN_PROCESO" | "TERMINADO" | "FALLIDO" | null;
    mode?: "MANUAL" | "AUTO";
    requested_by?: string | null;
    requested_at?: string;
    started_at?: string;
    finished_at?: string | null;
    error?: string | null;
    students?: number;
    checked?: number;
    matching?: number;
    different?: number;
    missing_in_core?: number;
    only_in_core?: number;
    closed_different?: number;
    skipped_busy?: number;
    queued?: number;
}

export const requestReconciliation = async (academicYearId: string): Promise<Reconciliation> => {
    const response = await api.post<Reconciliation>(`${base()}/reconciliation`, null, {
        params: { academic_year_id: academicYearId },
    });
    return response.data;
};

export const getReconciliation = async (academicYearId: string): Promise<Reconciliation> => {
    const response = await api.get<Reconciliation>(`${base()}/reconciliation`, {
        params: { academic_year_id: academicYearId },
    });
    return response.data;
};
