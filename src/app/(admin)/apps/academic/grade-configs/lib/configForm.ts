import { LetterScaleEntry, SpecialMark } from "@/interfaces/IGrade";
import {
    AverageMode,
    CaptureFormat,
    DisplayFormat,
    FailingRounding,
    GradeConfigFields,
    GradeConfigRead,
    GradeConfigScope,
    GradeSettings,
    GradeTermRule,
    GradeTypeRule,
    RoundingOperation,
} from "@/interfaces/IGradeConfig";
import { TermRead } from "@/interfaces/ITerm";

import {
    CAPTURE_OPTIONS,
    COURSE_TYPE_OPTIONS,
    DISPLAY_OPTIONS,
    ROUNDING_OPTIONS,
    TERM_RULE_TYPE_OPTIONS,
    labelOf,
} from "../constants";

// The grade config as the form edits it: numbers as the inputs' text, and
// each rule with the groups of settings it changes (the rest is the
// config's).

export interface LetterRow {
    letter: string;
    value: string;
    min_value: string;
    max_value: string;
}

export interface SpecialRow {
    code: string;
    label: string;
    effect: SpecialMark["effect"];
}

export interface SettingsForm {
    rounding_operation: RoundingOperation;
    rounding_decimals: string;
    failing_rounding: FailingRounding | "";
    failing_constant: string; // CONSTANTE's: a number or a special mark's code
    capture_format: CaptureFormat;
    capture_decimals: string;
    display_format: DisplayFormat;
    min_grade: string;
    max_grade: string;
    min_passed_grade: string;
    letter_scale: LetterRow[];
    special_marks: SpecialRow[];
}

export type TypeGroup = "rounding" | "format" | "scale" | "letters" | "specials";
export type TermGroup = "rounding" | "display" | "letters";
type Group = TypeGroup | TermGroup;

export const TYPE_RULE_GROUPS: { group: TypeGroup; label: string }[] = [
    { group: "rounding", label: "Redondeo" },
    { group: "format", label: "Captura y presentación" },
    { group: "scale", label: "Escala" },
    { group: "letters", label: "Letras" },
    { group: "specials", label: "Marcas especiales" },
];

export const TERM_RULE_GROUPS: { group: TermGroup; label: string }[] = [
    { group: "rounding", label: "Redondeo" },
    { group: "display", label: "Presentación" },
    { group: "letters", label: "Letras" },
];

const GROUP_FIELDS: Record<Group, (keyof SettingsForm)[]> = {
    rounding: ["rounding_operation", "rounding_decimals", "failing_rounding", "failing_constant"],
    format: ["capture_format", "capture_decimals", "display_format"],
    display: ["display_format"],
    scale: ["min_grade", "max_grade", "min_passed_grade"],
    letters: ["letter_scale"],
    specials: ["special_marks"],
};

export interface TypeRuleForm {
    id: number;
    course_types: string[];
    groups: TypeGroup[];
    settings: SettingsForm;
}

export interface TermRuleForm {
    id: number;
    term_types: string[];
    average_mode: AverageMode;
    groups: TermGroup[];
    settings: SettingsForm;
}

export interface ConfigForm {
    grade_config_id: string;
    curriculum_id: string; // a curriculum's config (the scope below empty)
    course_id: string; // a root course's config (the rest of the scope empty)
    academic_stage_id: string;
    campus_id: string; // a general config of one campus ("": of every campus)
    academic_program_id: string;
    academic_modality_id: string;
    program_year_id: string;
    effective_date: string;
    general: SettingsForm;
    type_rules: TypeRuleForm[];
    term_rules: TermRuleForm[];
}

let nextId = 0;
export const newId = () => ++nextId;

export const emptyLetter = (): LetterRow => ({ letter: "", value: "", min_value: "", max_value: "" });

export const emptySpecial = (): SpecialRow => ({ code: "", label: "", effect: "EXCLUDE" });

export const defaultSettings = (): SettingsForm => ({
    rounding_operation: "HALF_UP",
    rounding_decimals: "1",
    failing_rounding: "FLOOR", // a new config's
    failing_constant: "",
    capture_format: "NUMERIC",
    capture_decimals: "0",
    display_format: "NUMERIC",
    min_grade: "0",
    max_grade: "10",
    min_passed_grade: "6",
    letter_scale: [],
    special_marks: [],
});

export const emptyForm = (stage = "", curriculum = "", course = ""): ConfigForm => ({
    grade_config_id: "",
    curriculum_id: course ? "" : curriculum,
    course_id: course,
    academic_stage_id: curriculum || course ? "" : stage,
    campus_id: "",
    academic_program_id: "",
    academic_modality_id: "",
    program_year_id: "",
    effective_date: new Date().toISOString().slice(0, 10),
    general: defaultSettings(),
    type_rules: [],
    term_rules: [],
});

// Copies of the settings of some groups, so a rule starts from the config's.
export const copyGroups = (target: SettingsForm, source: SettingsForm, groups: Group[]): SettingsForm => {
    const next = { ...target };
    groups.forEach((group) =>
        GROUP_FIELDS[group].forEach((field) => {
            const value = source[field];
            (next[field] as unknown) = Array.isArray(value) ? value.map((row) => ({ ...row })) : value;
        }),
    );
    return next;
};

// The settings of some types: the config's, with those of the rule's groups.
export const mergedSettings = (general: SettingsForm, rule?: { groups: Group[]; settings: SettingsForm }) =>
    rule ? copyGroups(general, rule.settings, rule.groups) : general;

export const usesLetters = (settings: SettingsForm) =>
    settings.capture_format === "LETTER" || settings.display_format !== "NUMERIC";

// The config's letters are needed: its settings use them, or a rule does
// without letters of its own.
export const generalLettersNeeded = (form: ConfigForm) =>
    usesLetters(form.general) ||
    form.type_rules.some(
        (rule) => !rule.groups.includes("letters") && usesLetters(mergedSettings(form.general, rule)),
    ) ||
    form.term_rules.some(
        (rule) =>
            !rule.groups.includes("letters") &&
            rule.groups.includes("display") &&
            rule.settings.display_format !== "NUMERIC",
    );

// --- From the API --------------------------------------------------------

const text = (value: number | null | undefined) => (value == null ? "" : String(value));

const lettersFrom = (entries: LetterScaleEntry[] = []): LetterRow[] =>
    entries.map((entry) => ({
        letter: entry.letter,
        value: text(entry.value),
        min_value: text(entry.min_value),
        max_value: text(entry.max_value),
    }));

const specialsFrom = (marks: SpecialMark[] = []): SpecialRow[] =>
    marks.map((mark) => ({ code: mark.code, label: mark.label ?? "", effect: mark.effect }));

type PartialSettings = { [K in keyof GradeSettings]?: GradeSettings[K] | null };

// Each given field of `settings` over `base`.
const settingsFrom = (settings: PartialSettings, base: SettingsForm): SettingsForm => ({
    rounding_operation: settings.rounding_operation ?? base.rounding_operation,
    rounding_decimals: settings.rounding_decimals != null ? String(settings.rounding_decimals) : base.rounding_decimals,
    failing_rounding: settings.failing_rounding ?? base.failing_rounding,
    failing_constant: settings.failing_constant ?? base.failing_constant,
    capture_format: settings.capture_format ?? base.capture_format,
    capture_decimals: settings.capture_decimals != null ? String(settings.capture_decimals) : base.capture_decimals,
    display_format: settings.display_format ?? base.display_format,
    min_grade: settings.min_grade != null ? String(settings.min_grade) : base.min_grade,
    max_grade: settings.max_grade != null ? String(settings.max_grade) : base.max_grade,
    min_passed_grade: settings.min_passed_grade != null ? String(settings.min_passed_grade) : base.min_passed_grade,
    letter_scale: settings.letter_scale ? lettersFrom(settings.letter_scale) : base.letter_scale,
    special_marks: settings.special_marks ? specialsFrom(settings.special_marks) : base.special_marks,
});

const groupsOf = <G extends Group>(rule: PartialSettings, groups: G[]) =>
    groups.filter((group) => GROUP_FIELDS[group].some((field) => rule[field as keyof GradeSettings] != null));

export const fromApi = (config: GradeConfigRead): ConfigForm => {
    const general = settingsFrom(config, {
        ...defaultSettings(),
        capture_decimals: "0", // saved before it existed: whole numbers, as the server reads it
        failing_rounding: "", // saved without it: as any other grade, as the server reads it
        min_grade: "",
        max_grade: "",
        min_passed_grade: "",
    });
    return {
        grade_config_id: config.grade_config_id,
        curriculum_id: config.curriculum_id ?? "",
        course_id: config.course_id ?? "",
        academic_stage_id: config.academic_stage_id ?? "",
        campus_id: config.campus_id ?? "",
        academic_program_id: config.academic_program_id ?? "",
        academic_modality_id: config.academic_modality_id ?? "",
        program_year_id: config.program_year_id ?? "",
        effective_date: (config.effective_date ?? "").slice(0, 10),
        general,
        type_rules: (config.type_rules ?? []).map((rule) => ({
            id: newId(),
            course_types: rule.course_types,
            groups: groupsOf(
                rule,
                TYPE_RULE_GROUPS.map((item) => item.group),
            ),
            settings: settingsFrom(rule, general),
        })),
        term_rules: (config.term_rules ?? []).map((rule) => ({
            id: newId(),
            term_types: rule.term_types,
            average_mode: rule.average_mode ?? "TOTAL",
            groups: groupsOf(
                rule,
                TERM_RULE_GROUPS.map((item) => item.group),
            ),
            settings: settingsFrom(rule, general),
        })),
    };
};

// --- To the API ----------------------------------------------------------

const number = (value: string) => (value.trim() === "" ? null : Number(value));

const filledLetters = (rows: LetterRow[]) =>
    rows.filter((row) => row.letter.trim() || row.value.trim() || row.min_value.trim() || row.max_value.trim());

const lettersTo = (rows: LetterRow[]): LetterScaleEntry[] =>
    filledLetters(rows).map((row) => ({
        letter: row.letter.trim().toUpperCase(),
        value: number(row.value),
        min_value: number(row.min_value),
        max_value: number(row.max_value),
    }));

const filledSpecials = (rows: SpecialRow[]) => rows.filter((row) => row.code.trim() || row.label.trim());

const specialsTo = (rows: SpecialRow[]): SpecialMark[] =>
    filledSpecials(rows).map((row) => ({
        code: row.code.trim().toUpperCase(),
        label: row.label.trim() || null,
        effect: row.effect,
    }));

const settingsTo = (settings: SettingsForm): GradeSettings => ({
    rounding_operation: settings.rounding_operation,
    rounding_decimals: Number(settings.rounding_decimals),
    failing_rounding: settings.failing_rounding || null,
    failing_constant:
        settings.failing_rounding === "CONSTANTE" ? settings.failing_constant.trim().toUpperCase() || null : null,
    capture_format: settings.capture_format,
    capture_decimals: number(settings.capture_decimals),
    display_format: settings.display_format,
    min_grade: number(settings.min_grade),
    max_grade: number(settings.max_grade),
    min_passed_grade: number(settings.min_passed_grade),
    letter_scale: lettersTo(settings.letter_scale),
    special_marks: specialsTo(settings.special_marks),
});

// The fields of a rule's groups.
const ruleFields = (settings: SettingsForm, groups: Group[]) => {
    const all = settingsTo(settings);
    return Object.fromEntries(
        groups.flatMap((group) => GROUP_FIELDS[group]).map((field) => [field, all[field as keyof GradeSettings]]),
    );
};

const orNull = (value: string) => value.trim() || null;

const onlyScope = (field: "curriculum_id" | "course_id", value: string): GradeConfigScope => ({
    curriculum_id: null,
    course_id: null,
    academic_stage_id: null,
    campus_id: null,
    academic_program_id: null,
    academic_modality_id: null,
    program_year_id: null,
    [field]: value,
});

export const scopeTo = (form: ConfigForm): GradeConfigScope =>
    form.course_id
        ? onlyScope("course_id", form.course_id)
        : form.curriculum_id
          ? onlyScope("curriculum_id", form.curriculum_id)
          : {
                curriculum_id: null,
                course_id: null,
                academic_stage_id: form.academic_stage_id,
                campus_id: orNull(form.campus_id),
                academic_program_id: orNull(form.academic_program_id),
                academic_modality_id: orNull(form.academic_modality_id),
                program_year_id: orNull(form.program_year_id),
            };

export const fieldsTo = (form: ConfigForm): GradeConfigFields => {
    const general = settingsTo(form.general);
    // Letters nothing uses would be refused.
    if (!generalLettersNeeded(form)) general.letter_scale = [];
    return {
        ...general,
        effective_date: form.effective_date,
        type_rules: form.type_rules.map(
            (rule) => ({ course_types: rule.course_types, ...ruleFields(rule.settings, rule.groups) }) as GradeTypeRule,
        ),
        term_rules: form.term_rules.map(
            (rule) =>
                ({
                    term_types: rule.term_types,
                    average_mode: rule.average_mode,
                    ...ruleFields(rule.settings, rule.groups),
                }) as GradeTermRule,
        ),
    };
};

// A key from its scope and date, when none is typed: "PR-PRBASICO-G1-2024-08-01"
// ("PR-P3-…" of campus 3),
// "PLAN-MKT26-2024-08-01", "CURSO-2026-MKT101-MKT-CAL-2024-08-01" (the
// course without its school).
export const suggestedKey = (form: ConfigForm) =>
    (form.course_id
        ? ["CURSO", form.course_id.replace(/^[^-]+-/, ""), form.effective_date]
        : form.curriculum_id
          ? ["PLAN", form.curriculum_id, form.effective_date]
          : [
                form.academic_stage_id,
                form.campus_id && `P${form.campus_id}`,
                form.academic_program_id,
                form.academic_modality_id,
                form.program_year_id && `G${form.program_year_id}`,
                form.effective_date,
            ]
    )
        .filter(Boolean)
        .join("-")
        .replace(/\s+/g, "");

// --- Checks before saving (the server checks the rest) ---------------------

const isNumber = (value: string) => value.trim() !== "" && !Number.isNaN(Number(value));

const checkSettings = (settings: SettingsForm, groups?: Group[]): string | null => {
    const has = (group: Group) => !groups || groups.includes(group);
    if (has("rounding")) {
        const decimals = Number(settings.rounding_decimals);
        if (!Number.isInteger(decimals) || decimals < 0 || decimals > 4)
            return "Los decimales del redondeo deben ser un entero de 0 a 4";
        if (settings.failing_rounding === "CONSTANTE" && !settings.failing_constant.trim())
            return "Indica el valor que se pone a las reprobadas (un número o una marca especial)";
    }
    if (has("format") && settings.capture_format === "NUMERIC") {
        const decimals = Number(settings.capture_decimals);
        if (settings.capture_decimals.trim() === "") return "Indica cuántos decimales se capturan (0: solo enteros)";
        if (!Number.isInteger(decimals) || decimals < 0 || decimals > 4)
            return "Los decimales de la captura deben ser un entero de 0 a 4";
    }
    if (has("scale")) {
        const scale: [string, string][] = [
            [settings.min_grade, "La calificación mínima"],
            [settings.max_grade, "La calificación máxima"],
            [settings.min_passed_grade, "La mínima aprobatoria"],
        ];
        const wrong = scale.find(([value]) => value.trim() !== "" && !isNumber(value));
        if (wrong) return `${wrong[1]} no es un número`;
    }
    if (has("letters")) {
        for (const row of filledLetters(settings.letter_scale)) {
            if (!row.letter.trim()) return "Hay una fila de letras sin letra";
            const wrong = [row.value, row.min_value, row.max_value].find(
                (value) => value.trim() !== "" && !isNumber(value),
            );
            if (wrong) return `La letra ${row.letter.trim().toUpperCase()} tiene "${wrong}", que no es un número`;
        }
    }
    if (has("specials") && filledSpecials(settings.special_marks).some((row) => !row.code.trim()))
        return "Hay una marca especial sin código";
    return null;
};

export const checkForm = (form: ConfigForm): string | null => {
    if (!form.course_id && !form.curriculum_id && !form.academic_stage_id) return "El nivel académico es requerido";
    if (!form.effective_date) return "La fecha efectiva es requerida";
    const general = checkSettings(form.general);
    if (general) return general;
    for (const rule of form.type_rules) {
        if (!rule.course_types.length) return "Cada regla por tipo de curso necesita al menos un tipo";
        if (!rule.groups.length) return "Cada regla por tipo de curso debe cambiar al menos un ajuste";
        const problem = checkSettings(rule.settings, rule.groups);
        if (problem) return problem;
    }
    for (const rule of form.term_rules) {
        if (!rule.term_types.length) return "Cada regla por tipo de periodo necesita al menos un tipo";
        const problem = checkSettings(rule.settings, rule.groups);
        if (problem) return problem;
    }
    return null;
};

const TYPE_LABELS = new Map(
    [...COURSE_TYPE_OPTIONS, ...TERM_RULE_TYPE_OPTIONS].map((option) => [option.value, option.label]),
);

// Pydantic's messages, without its prefix, the API's field names and type
// keys ("Regla de PROMEDIO_FINAL" -> "Regla de Promedio final").
export const cleanApiMessage = (message: string) =>
    message
        .replace(/^Value error, /, "")
        .replace(/\s*\((letter_scale|value|min_value, max_value)\)/g, "")
        .replace(/\b[A-Z][A-Z_]+[A-Z]\b/g, (key) => TYPE_LABELS.get(key) ?? key)
        .trim();

// --- Summary ---------------------------------------------------------------

// "enteros", "con 1 decimal", "con 2 decimales" ("" if not set).
export const captureDecimalsText = (value: string) => {
    if (value.trim() === "") return "";
    const decimals = Number(value);
    return decimals === 0 ? "enteros" : `con ${decimals} decimal${decimals === 1 ? "" : "es"}`;
};

// "redondear .5 hacia arriba a 0 dec.": which way a half goes matters (9.5
// is 10 or 9), so it is part of the summary.
export const roundingText = (settings: SettingsForm) =>
    `${labelOf(ROUNDING_OPTIONS, settings.rounding_operation)
        .replace(/ \((.*)\)/, " $1")
        .toLowerCase()} a ${settings.rounding_decimals} dec.${
        settings.failing_rounding
            ? `, reprobadas: ${
                  settings.failing_rounding === "CONSTANTE"
                      ? settings.failing_constant.trim().toUpperCase() || "(sin valor)"
                      : FAILING_ROUNDING_TEXT[settings.failing_rounding]
              }`
            : ""
    }`;

const FAILING_ROUNDING_TEXT: Record<FailingRounding, string> = {
    FLOOR: "floor (entero de abajo)",
    TRUNCAR: "truncar",
    CONSTANTE: "un valor fijo",
    MAXIMA_REPROBATORIA: "máxima reprobatoria",
    CALIFICACION_MINIMA: "calificación mínima",
};

export const displayText = (settings: SettingsForm) =>
    `se muestra con ${labelOf(DISPLAY_OPTIONS, settings.display_format).toLowerCase()}`;

// One line on how grades of these settings are captured, rounded and shown.
export const describeSettings = (settings: SettingsForm): string => {
    const parts: string[] = [];
    const letters = filledLetters(settings.letter_scale).map((row) => row.letter.trim().toUpperCase());
    if (settings.capture_format === "LETTER") parts.push(`Letras ${letters.join(", ") || "(sin definir)"}`);
    else
        parts.push(
            `${labelOf(CAPTURE_OPTIONS, settings.capture_format)} ${captureDecimalsText(settings.capture_decimals)}`.trim(),
        );
    if (settings.min_grade && settings.max_grade)
        parts.push(
            `${settings.min_grade}–${settings.max_grade}${settings.min_passed_grade ? `, aprueba ${settings.min_passed_grade}` : ""}`,
        );
    parts.push(roundingText(settings));
    if (settings.display_format !== "NUMERIC") parts.push(displayText(settings));
    const marks = filledSpecials(settings.special_marks).map((row) => row.code.trim().toUpperCase());
    if (marks.length) parts.push(`marcas ${marks.join(", ")}`);
    return parts.join(" · ");
};

// --- Versions --------------------------------------------------------------

export type ConfigStatus = "CURRENT" | "SCHEDULED" | "REPLACED";

const scopeKey = (config: GradeConfigRead) =>
    [
        config.course_id,
        config.curriculum_id,
        config.academic_stage_id,
        config.campus_id,
        config.academic_program_id,
        config.academic_modality_id,
        config.program_year_id,
    ]
        .map((value) => value ?? "")
        .join("|");

// Of the configs of one scope: the latest started is current, the later ones
// are scheduled and the earlier ones replaced.
export const configStatuses = (configs: GradeConfigRead[], today = new Date().toISOString().slice(0, 10)) => {
    const statuses = new Map<string, ConfigStatus>();
    const byScope = new Map<string, GradeConfigRead[]>();
    configs.forEach((config) => byScope.set(scopeKey(config), [...(byScope.get(scopeKey(config)) ?? []), config]));
    byScope.forEach((list) => {
        const started = list
            .filter((config) => (config.effective_date ?? "") <= today)
            .sort((a, b) => (b.effective_date ?? "").localeCompare(a.effective_date ?? ""));
        list.forEach((config) =>
            statuses.set(
                config.grade_config_id,
                (config.effective_date ?? "") > today ? "SCHEDULED" : config === started[0] ? "CURRENT" : "REPLACED",
            ),
        );
    });
    return statuses;
};

// --- Terms it doesn't reach -------------------------------------------------

export interface UncoveredTerm {
    term: TermRead;
    opens: string; // YYYY-MM-DD
}

const NARROWING: ("academic_program_id" | "academic_modality_id" | "program_year_id")[] = [
    "academic_program_id",
    "academic_modality_id",
    "program_year_id",
];

// The curriculum or course of a curriculum's or course's config: its stage,
// program and, for a course, year (the terms it reaches) and its other
// versions.
export interface PlanScope {
    academic_stage_id: string;
    academic_program_id: string | null;
    academic_year_id?: string | null;
    configs: GradeConfigRead[];
}

// Terms of the stage still open for capture (closing today or later) that
// opened before the config's date and that no other config of the same or a
// broader scope reaches on that day (of every campus, or of its campus):
// their courses have no config (the
// curriculum's scale, any decimals). A term uses the configs in force when it
// opens. For a curriculum's or course's config (`plan`), those that no other
// version of it reaches: they keep the inherited config.
export const uncoveredTerms = (
    terms: TermRead[],
    configs: GradeConfigRead[],
    form: ConfigForm,
    ownId?: string,
    today = new Date().toISOString().slice(0, 10),
    plan?: PlanScope | null,
): UncoveredTerm[] => {
    if ((form.curriculum_id || form.course_id) && !plan) return [];
    const scope = scopeTo(form);
    const stage = plan ? plan.academic_stage_id : form.academic_stage_id;
    const program = plan ? plan.academic_program_id : scope.academic_program_id;
    if (!stage || !form.effective_date) return [];
    const others = (plan ? plan.configs : configs).filter(
        (config) =>
            config.grade_config_id !== ownId &&
            (plan ||
                (config.academic_stage_id === form.academic_stage_id &&
                    (!config.campus_id || config.campus_id === scope.campus_id) &&
                    NARROWING.every((field) => !config[field] || config[field] === scope[field]))),
    );
    return terms
        .filter(
            (term) =>
                term.academic_stage_id === stage &&
                // a campus's config: the general terms and its campus's
                !(scope.campus_id && term.campus_id && term.campus_id !== scope.campus_id) &&
                (!plan?.academic_year_id || term.academic_year_id === plan.academic_year_id),
        )
        .map((term) => ({ term, opens: (term.opening_time ?? "").slice(0, 10) }))
        .filter(
            ({ term, opens }) =>
                opens &&
                opens < form.effective_date &&
                (term.closing_time ?? "").slice(0, 10) >= today &&
                // a term of another program isn't of a config of one program
                !(program && term.academic_program_id && term.academic_program_id !== program) &&
                !others.some((config) => (config.effective_date ?? "") <= opens),
        )
        .sort((a, b) => a.opens.localeCompare(b.opens));
};
