import { HistoryValues, attemptTypeLabel } from "@/services/academicHistory.service";

export const STATUS_OPTIONS = [
    { value: "APROBADA", label: "Aprobada" },
    { value: "REPROBADA", label: "Reprobada" },
];

// The grade as the history shows it: as the config formats it, else the
// number, else the special mark.
export const shownMark = (values: HistoryValues) =>
    values.display ?? (values.mark != null ? String(values.mark) : (values.special_mark ?? "—"));

export const formatDate = (value?: string | null) =>
    value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString() : "";

export const formatDateTime = (value?: string | null) => (value ? new Date(value).toLocaleString() : "");

export function StatusBadge({ status }: { status?: string | null }) {
    if (!status) return null;
    return (
        <span className={`badge badge-sm ${status === "APROBADA" ? "badge-success" : "badge-error"}`}>
            {status === "APROBADA" ? "Aprobada" : "Reprobada"}
        </span>
    );
}

export function ModeBadge({ mode }: { mode?: string | null }) {
    if (!mode) return null;
    return (
        <span className={`badge badge-sm ${mode === "ORDINARIO" ? "badge-ghost" : "badge-info badge-outline"}`}>
            {attemptTypeLabel(mode)}
        </span>
    );
}

// "" -> null, a number from the field's text.
export const numberOrNull = (value: string) => {
    const text = value.trim().replace(",", ".");
    if (!text) return null;
    const found = Number(text);
    return Number.isFinite(found) ? found : null;
};

export const textOrNull = (value: string) => (value.trim() ? value.trim() : null);
