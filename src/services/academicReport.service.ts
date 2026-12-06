import { AcademicDataset, DatasetInfo, DatasetQuery, ReportFormat, ReportOutput } from "@/interfaces/IAcademicReport";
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

const fileNameOf = (disposition: string | undefined, fallback: string) =>
    /filename="?([^";]+)"?/.exec(disposition ?? "")?.[1] ?? fallback;

// Prints with reports-api: a PDF opens in a new tab (to see it and print
// it); Excel and CSV are downloaded.
export const printAcademicReport = async (query: DatasetQuery, output: ReportOutput) => {
    const response = await reportsApi.post(
        `${schoolPath()}/reports/academic/print`,
        { ...clean(query), output },
        { responseType: "blob" },
    );
    const blob = response.data as Blob;
    const url = URL.createObjectURL(blob);
    if (output === "PDF") {
        window.open(url, "_blank");
    } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = fileNameOf(response.headers["content-disposition"], `acta.${output.toLowerCase()}`);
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
