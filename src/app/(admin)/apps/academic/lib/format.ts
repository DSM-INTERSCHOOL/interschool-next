// Course-graph returns ISO datetimes; show them as local date + time.
export const formatDateTime = (value?: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
};
