import { CourseGradeFormat, LetterScaleEntry, SpecialMark } from "@/interfaces/IGrade";

// How the mark of a course is captured and shown, from its grade config
// (`grade_format` of the sheet): numbers or letters of its scale, special
// marks ("NP", "EX") in either, the scale of its numbers, and whether
// numbers are shown as letters. The number is what every calculation uses;
// a letter or special mark is typed in the mark cell and saved as
// `mark_letter` (the server gives it its number).

export interface GradeBounds {
    min: number;
    passing: number;
    max: number;
}

export interface MarkFormat {
    capture: "NUMERIC" | "LETTER";
    display: "NUMERIC" | "LETTER" | "BOTH";
    letters: LetterScaleEntry[];
    specials: SpecialMark[];
    lettersOnly: boolean;
    decimals: number | null; // decimals a typed number may have (null: any)
    configured: boolean; // a grade config applies (otherwise the curriculum's scale)
    config: ConfigSource | null; // which one
    bounds: GradeBounds | null;
}

// The grade config a course takes: its key, where it comes from and from when.
export interface ConfigSource {
    id: string;
    scope: "COURSE" | "CURRICULUM" | "GENERAL";
    effectiveDate: string | null;
}

export const CONFIG_SCOPE_LABELS: Record<ConfigSource["scope"], string> = {
    COURSE: "Materia",
    CURRICULUM: "Plan de estudios",
    GENERAL: "General",
};

const isNumber = (value: string) => value.trim() !== "" && !Number.isNaN(Number(value));

const code = (value: string) => value.trim().toUpperCase();

// A course without config: numbers within the curriculum's scale (`fallback`).
export const markFormat = (format: CourseGradeFormat | undefined, fallback: GradeBounds | null): MarkFormat => {
    const scale = format?.scale;
    return {
        capture: format?.capture_format ?? "NUMERIC",
        display: format?.display_format ?? "NUMERIC",
        letters: format?.letter_scale ?? [],
        specials: format?.special_marks ?? [],
        lettersOnly: !!format?.letters_only,
        decimals: format?.capture_decimals ?? null,
        configured: !!format?.grade_config_id,
        config: format?.grade_config_id
            ? {
                  id: format.grade_config_id,
                  scope: format.grade_config_scope ?? "GENERAL",
                  effectiveDate: format.grade_config_effective_date ?? null,
              }
            : null,
        bounds:
            scale && scale.max_grade > scale.min_grade
                ? { min: scale.min_grade, passing: scale.min_passed_grade, max: scale.max_grade }
                : fallback,
    };
};

export const findSpecial = (format: MarkFormat, value: string) =>
    format.specials.find((mark) => code(mark.code) === code(value)) ?? null;

const findLetter = (format: MarkFormat, value: string) =>
    format.letters.find((entry) => code(entry.letter) === code(value)) ?? null;

// The letter a number shows as (the letter scale's ranges: [min, max), the
// top of the scale included), when the course shows letters.
export const letterOf = (format: MarkFormat, value: string): string | null => {
    if (format.display === "NUMERIC" || !isNumber(value)) return null;
    const number = Number(value);
    const ranged = format.letters
        .filter((entry) => entry.min_value != null && entry.max_value != null)
        .sort((a, b) => a.min_value! - b.min_value!);
    const found = ranged.find(
        (entry, index) =>
            (entry.min_value! <= number && number < entry.max_value!) ||
            (index === ranged.length - 1 && number === entry.max_value),
    );
    return found?.letter ?? null;
};

// The number a typed mark stands for in calculations (null: none, or it
// doesn't count).
const numberOf = (format: MarkFormat, value: string): number | null => {
    if (isNumber(value)) return Number(value);
    const special = findSpecial(format, value);
    if (special) return special.effect === "ZERO" && format.bounds ? format.bounds.min : null;
    const letter = findLetter(format, value);
    return letter?.value ?? null;
};

const list = (values: string[]) => values.join(", ");

export type MarkIssue = { level: "error" | "warning"; message: string } | null;

// A typed mark: a special mark; in a course graded with letters, a letter of
// its scale; otherwise a number within its scale.
export const checkMark = (format: MarkFormat, raw: string): MarkIssue => {
    const value = raw.trim();
    if (!value || findSpecial(format, value)) return null;
    const marks = format.specials.map((mark) => mark.code);
    if (format.capture === "LETTER") {
        if (findLetter(format, value)) return null;
        const allowed = list([...format.letters.map((entry) => entry.letter), ...marks]);
        return isNumber(value)
            ? { level: "error", message: `Se captura con letras: ${allowed}` }
            : { level: "error", message: `"${code(value)}" no es una letra de la escala (${allowed})` };
    }
    if (!isNumber(value))
        return marks.length
            ? { level: "error", message: `Captura un número o una marca (${list(marks)})` }
            : { level: "error", message: "No es un número" };
    const mark = Number(value);
    if (format.bounds && (mark < format.bounds.min || mark > format.bounds.max))
        return { level: "error", message: `Debe estar entre ${format.bounds.min} y ${format.bounds.max}` };
    if (format.decimals != null && decimalsOf(value) > format.decimals)
        return {
            level: "error",
            message:
                format.decimals === 0
                    ? "Se captura sin decimales"
                    : `Máximo ${format.decimals} decimal${format.decimals === 1 ? "" : "es"}`,
        };
    return null;
};

// Decimals of a typed number, without trailing zeros ("8.50" has 1).
const decimalsOf = (value: string) => {
    const fraction = value.trim().split(".")[1] ?? "";
    return fraction.replace(/0+$/, "").length;
};

export const isFailingMark = (format: MarkFormat, value: string) => {
    if (!format.bounds || !value.trim()) return false;
    const number = numberOf(format, value);
    return number != null && number < format.bounds.passing;
};

// What is sent for a typed mark: a number in `mark`; a letter or special
// mark in `mark_letter` (normalized).
export const markPayload = (value: string): { mark: string | null; mark_letter: string | null } => {
    const text = value.trim();
    if (!text) return { mark: null, mark_letter: null };
    return isNumber(text) ? { mark: text, mark_letter: null } : { mark: null, mark_letter: code(text) };
};

// What a calculated mark shows: its number, its letter or both.
export const shownMark = (format: MarkFormat, number: string): string => {
    const letter = letterOf(format, number);
    if (!letter) return number;
    return format.display === "LETTER" ? letter : `${number} · ${letter}`;
};

// One line on how the course's mark is captured, for its legend.
export const markLegend = (format: MarkFormat): string => {
    const parts: string[] = [];
    if (format.capture === "LETTER") parts.push(`Letras ${list(format.letters.map((entry) => entry.letter))}`);
    else if (format.bounds) parts.push(`Escala ${format.bounds.min}–${format.bounds.max}`);
    if (format.capture === "NUMERIC" && format.decimals != null)
        parts.push(
            format.decimals === 0 ? "enteros" : `hasta ${format.decimals} decimal${format.decimals === 1 ? "" : "es"}`,
        );
    if (format.bounds && !format.lettersOnly) parts.push(`aprobatoria ${format.bounds.passing}`);
    if (format.display !== "NUMERIC" && format.capture !== "LETTER")
        parts.push(`se muestra ${format.display === "LETTER" ? "con letra" : "con número y letra"}`);
    format.specials.forEach((mark) =>
        parts.push(
            `${mark.code}${mark.label ? ` (${mark.label})` : ""} ${mark.effect === "ZERO" ? "cuenta como mínima" : "no cuenta"}`,
        ),
    );
    return parts.join(" · ");
};

// What can be typed in the mark of a course graded with letters (for the
// spreadsheet's list), or null.
export const allowedMarks = (format: MarkFormat): string[] | null =>
    format.capture === "LETTER"
        ? [...format.letters.map((entry) => entry.letter), ...format.specials.map((mark) => mark.code)]
        : null;
