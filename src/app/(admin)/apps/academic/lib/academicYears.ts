import { IAcademicYear } from "@/interfaces/IAcademicYear";

// The cycle (academic year) list the screens offer, kept short, and the one
// they open with. By the year's dates (effective ones, official as fallback):
//   current  — today between its start and its end;
//   upcoming — starts after today;
//   past     — ended before today.
// The default: the oldest current one (the one still being finished when two
// overlap); with none current, the oldest upcoming; with neither, the latest
// past one. A current year that started more than STALE_DAYS ago (its end
// pushed far out, a whole cycle later) is still offered but isn't the default
// while a newer one is current.
// The list: the default and the current and upcoming ones nearest to it,
// then (on the screens that look back) the latest past ones, up to
// MAX_YEARS; newest first.

export const MAX_YEARS = 5;
// about 13 months: a yearly cycle plus its closing
export const STALE_DAYS = 395;

export type YearPhase = "CURRENT" | "UPCOMING" | "PAST";

const startOf = (year: IAcademicYear) => year.effective_start_date || year.official_start_date || "";
const endOf = (year: IAcademicYear) => year.effective_end_date || year.official_end_date || "";

// today as YYYY-MM-DD, local
export const today = (now = new Date()) =>
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

export const yearPhase = (year: IAcademicYear, on: string): YearPhase => {
    const start = startOf(year);
    const end = endOf(year);
    if (start && start > on) return "UPCOMING";
    if (end && end < on) return "PAST";
    return "CURRENT";
};

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

// oldest first (by start, then end, then key)
const byStart = (a: IAcademicYear, b: IAcademicYear) =>
    startOf(a).localeCompare(startOf(b)) ||
    endOf(a).localeCompare(endOf(b)) ||
    a.academic_year_key.localeCompare(b.academic_year_key);

export interface CompactYears {
    // the years offered, newest first
    years: IAcademicYear[];
    // the year the screens open with (key), "" with no years at all
    defaultKey: string;
    // years left out of the list
    hidden: number;
}

export const compactYears = (
    all: IAcademicYear[],
    {
        on = today(),
        includePast = false,
        max = MAX_YEARS,
        keep,
    }: { on?: string; includePast?: boolean; max?: number; keep?: string } = {},
): CompactYears => {
    const sorted = [...all].sort(byStart);
    const current = sorted.filter((year) => yearPhase(year, on) === "CURRENT");
    const upcoming = sorted.filter((year) => yearPhase(year, on) === "UPCOMING");
    const past = sorted.filter((year) => yearPhase(year, on) === "PAST").reverse(); // latest first

    // the in-force ones from the default on (the oldest current, then the
    // rest by start), so the nearest stay when there are more than `max`
    const inForce = [...current, ...upcoming].slice(0, max);
    const chosen = [...inForce];
    // the past ones: on the screens that look back, to fill the list; on
    // the others only when nothing is in force (so the screen isn't empty)
    if (includePast) chosen.push(...past.slice(0, max - chosen.length));
    else if (chosen.length === 0) chosen.push(...past.slice(0, 1));

    // a year asked for (from a link, a record) stays, over the limit
    const kept = keep ? all.find((year) => year.academic_year_key === keep) : undefined;
    if (kept && !chosen.includes(kept)) chosen.push(kept);

    const fresh = current.filter((year) => !startOf(year) || daysBetween(startOf(year), on) <= STALE_DAYS);
    const defaultYear = fresh[0] ?? current[0] ?? upcoming[0] ?? past[0];
    if (defaultYear && !chosen.includes(defaultYear)) chosen.push(defaultYear);
    return {
        years: chosen.sort(byStart).reverse(),
        defaultKey: defaultYear?.academic_year_key ?? "",
        hidden: includePast
            ? all.length - chosen.length
            : Math.max(0, current.length + upcoming.length - inForce.length),
    };
};
