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
    // a closing (not a preview) consolidates its final results into the
    // academic history; error: the closing stands, the history wasn't updated
    history?: {
        students?: number;
        attempts_created?: number;
        attempts_updated?: number;
        attempts_deleted?: number;
        history_created?: number;
        history_updated?: number;
        error?: string;
    };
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
    // a closing by term: by its dates (closed when its closing time plus
    // the grace days are past, reopened when its closing time moves later)
    academic_stage_id: string | null;
    // the campus whose own terms it closed ("" the stage's general ones)
    campus_id?: string | null;
    term_id: string | null;
    term_closing_time: string | null;
    scope: RecordScope;
    mode: string; // MANUAL | AUTO (a term's, by its dates)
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

// What the academic record couldn't take: changes to closed terms or years
// (CHANGED_AFTER_CLOSE) and terms the automatic closing couldn't close
// (TERM_CLOSE_BLOCKED).
export interface RecordIssue {
    id: number;
    academic_year_id: string | null;
    academic_stage_id: string | null;
    person_id: string | null;
    course_id: string | null;
    term_id: string | null;
    type: string;
    detail: { message?: string; change?: string; count?: number; issues?: { type: string; message?: string }[] };
    source: string;
    created: string;
}

// Corrections after a closing: the grades' current value of each change a
// closed year or term didn't take, written in the record (the row stays
// closed, logged with the reason); then the student's academic history is
// consolidated again. dry_run: what would change.
export interface CorrectionValues {
    mark?: string | null;
    display?: string | null;
    passed?: boolean | null;
}

export interface CorrectionChange {
    issue_id: number;
    person_id: string;
    academic_year_id: string;
    course_id: string;
    term_id: string;
    subject_name?: string | null;
    term_name?: string | null;
    change: "INSERT" | "UPDATE" | "DELETE";
    before: CorrectionValues | null;
    after: CorrectionValues | null;
}

export interface CorrectionReport {
    dry_run: boolean;
    issues: number;
    rows_applied: number;
    changes: CorrectionChange[];
    // by school year: the history consolidated again (students whose year is closed)
    history: Record<
        string,
        { students?: number; attempts_created?: number; attempts_updated?: number; error?: string }
    >;
}

export const applyRecordIssues = async (
    issueIds: number[],
    reason: string | null,
    dryRun: boolean,
): Promise<CorrectionReport> => {
    const response = await api.post<CorrectionReport>(
        `${base()}/issues/apply`,
        { issue_ids: issueIds, reason, dry_run: dryRun },
        { timeout: 5 * 60 * 1000 },
    );
    return response.data;
};

export const getRecordIssues = async (academicYearId: string): Promise<RecordIssue[]> => {
    const response = await api.get<RecordIssue[]>(`${base()}/issues`, {
        params: { academic_year_id: academicYearId },
    });
    return response.data;
};
