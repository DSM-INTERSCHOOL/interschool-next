import {
    AcademicDataset,
    ClassListDataset,
    ConcentrateDataset,
    DatasetInfo,
    DatasetQuery,
    ReportCardDataset,
    ReportFormat,
    ReportFormatInput,
    ReportFormatRead,
    ReportOutput,
} from "@/interfaces/IAcademicReport";
import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";
import reportsApi from "./reportsApi";

// Academic reports: what the screens show comes from core's datasets; the
// same request, sent to reports-api, prints it (PDF, Excel, CSV).

// core (api: NEXT_PUBLIC_API_CONSULTATION_URL) and reports-api
// (NEXT_PUBLIC_API_REPORTS_URL) are both configured ending in /schools
const schoolPath = () => `/${getOrgConfig().schoolId}`;

// The formats of a type that apply to a selection (its stage...), the
// default ones first.
export const getReportFormats = async (
    reportType: string,
    selection: Record<string, string | undefined> = {},
): Promise<ReportFormat[]> => {
    const params: Record<string, string> = { module: "ACADEMICO", report_type: reportType, status: "ACTIVO" };
    Object.entries(selection).forEach(([key, value]) => value && (params[key] = value));
    const response = await api.get<ReportFormat[]>(`${schoolPath()}/reports/formats`, { params });
    return response.data;
};

export const getDatasetInfo = async (name = "academic.grades"): Promise<DatasetInfo | null> => {
    const response = await api.get<DatasetInfo[]>(`${schoolPath()}/reports/datasets`);
    return response.data.find((dataset) => dataset.name === name) ?? null;
};

// ---- The formats' catalog (reports.report_format): the school's own and
// the global ones (of every school; one of its own with the same code
// replaces it in the school).

// Every format of the module (any status), the school's and the active global ones.
export const listReportFormats = async (module = "ACADEMICO"): Promise<ReportFormatRead[]> => {
    const response = await api.get<ReportFormatRead[]>(`${schoolPath()}/reports/formats`, { params: { module } });
    return response.data;
};

// The format the school uses by that code: its own, else the global one.
export const getReportFormat = async (code: string): Promise<ReportFormatRead> => {
    const response = await api.get<ReportFormatRead>(`${schoolPath()}/reports/formats/${encodeURIComponent(code)}`);
    return response.data;
};

export const createReportFormat = async (format: ReportFormatInput): Promise<ReportFormatRead> => {
    const response = await api.post<ReportFormatRead>(`${schoolPath()}/reports/formats`, format);
    return response.data;
};

// One of the school's own (its code doesn't change).
export const updateReportFormat = async (code: string, format: ReportFormatInput): Promise<ReportFormatRead> => {
    const fields = { ...format };
    delete fields.code;
    const response = await api.put<ReportFormatRead>(
        `${schoolPath()}/reports/formats/${encodeURIComponent(code)}`,
        fields,
    );
    return response.data;
};

export const deleteReportFormat = async (code: string): Promise<void> => {
    await api.delete(`${schoolPath()}/reports/formats/${encodeURIComponent(code)}`);
};

// The datasets, with what their formats can set and their default options.
export const listDatasets = async (): Promise<DatasetInfo[]> => {
    const response = await api.get<DatasetInfo[]>(`${schoolPath()}/reports/datasets`);
    return response.data;
};

const clean = (query: DatasetQuery) => ({
    ...query,
    filters: Object.fromEntries(Object.entries(query.filters).filter(([, value]) => value)),
});

// The groups (an acta per course...) without their rows: to list them.
export const listReportGroups = async (query: DatasetQuery): Promise<AcademicDataset> => {
    const response = await api.post<AcademicDataset>(`${schoolPath()}/reports/datasets/academic.grades`, clean(query), {
        params: { include_rows: false },
    });
    return response.data;
};

export const getReportDataset = async (query: DatasetQuery): Promise<AcademicDataset> => {
    const response = await api.post<AcademicDataset>(`${schoolPath()}/reports/datasets/academic.grades`, clean(query));
    return response.data;
};

export const CONCENTRATE_DATASET = "academic.concentrate";

// A concentrado: its pages (a group each), with their rows or without them
// (to list them).
export const getConcentrateDataset = async (query: DatasetQuery, includeRows = true): Promise<ConcentrateDataset> => {
    const response = await api.post<ConcentrateDataset>(
        `${schoolPath()}/reports/datasets/${CONCENTRATE_DATASET}`,
        clean(query),
        { params: { include_rows: includeRows } },
    );
    return response.data;
};

export const REPORT_CARD_DATASET = "academic.report_card";

// Boletas: one per student, with their rows or without them (to list them).
export const getReportCardDataset = async (query: DatasetQuery, includeRows = true): Promise<ReportCardDataset> => {
    const response = await api.post<ReportCardDataset>(
        `${schoolPath()}/reports/datasets/${REPORT_CARD_DATASET}`,
        clean(query),
        { params: { include_rows: includeRows } },
    );
    return response.data;
};

export const GROUP_LIST_DATASET = "academic.group_enrollment";
export const SUBJECT_LIST_DATASET = "academic.subject_enrollment";

// Class lists (of each group, or of each subject of a group): with their
// students or without them (to list them).
export const getClassListDataset = async (
    dataset: string,
    query: DatasetQuery,
    includeRows = true,
): Promise<ClassListDataset> => {
    const response = await api.post<ClassListDataset>(`${schoolPath()}/reports/datasets/${dataset}`, clean(query), {
        params: { include_rows: includeRows },
    });
    return response.data;
};

const PRINT_NAMES: Record<string, string> = {
    [CONCENTRATE_DATASET]: "concentrado",
    [REPORT_CARD_DATASET]: "boletas",
    [GROUP_LIST_DATASET]: "lista-grupo",
    [SUBJECT_LIST_DATASET]: "lista-materia",
};

const fileNameOf = (disposition: string | undefined, fallback: string) =>
    /filename="?([^";]+)"?/.exec(disposition ?? "")?.[1] ?? fallback;

// Prints with reports-api: a PDF opens in a new tab (to see it and print
// it); Excel and CSV are downloaded.
export const printAcademicReport = async (query: DatasetQuery, output: ReportOutput, dataset?: string) => {
    const response = await reportsApi.post(
        `${schoolPath()}/reports/academic/print`,
        { ...clean(query), output, ...(dataset ? { dataset } : {}) },
        { responseType: "blob" },
    );
    const blob = response.data as Blob;
    const url = URL.createObjectURL(blob);
    if (output === "PDF") {
        window.open(url, "_blank");
    } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = fileNameOf(
            response.headers["content-disposition"],
            `${(dataset && PRINT_NAMES[dataset]) || "acta"}.${output.toLowerCase()}`,
        );
        link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

// A failed print answers a blob: its text is the error.
export const printErrorMessage = async (error: unknown): Promise<string> => {
    const data = (error as { response?: { data?: unknown } })?.response?.data;
    if (data instanceof Blob) {
        try {
            const text = await data.text();
            try {
                const parsed = JSON.parse(text);
                const detail = parsed.detail ?? parsed.message ?? text;
                return typeof detail === "string" ? detail : JSON.stringify(detail);
            } catch {
                return text || "No se pudo imprimir";
            }
        } catch {
            return "No se pudo imprimir";
        }
    }
    return (error as Error)?.message ?? "No se pudo imprimir";
};
