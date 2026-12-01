import { SelectOption } from "../../hooks/useAcademicOptions";
import { AVERAGE_MODE_OPTIONS, COURSE_TYPE_OPTIONS, TERM_RULE_TYPE_OPTIONS } from "../constants";
import {
    SettingsForm,
    TERM_RULE_GROUPS,
    TYPE_RULE_GROUPS,
    TermGroup,
    TermRuleForm,
    TypeGroup,
    TypeRuleForm,
    copyGroups,
    describeSettings,
    displayText,
    mergedSettings,
    roundingText,
    usesLetters,
} from "../lib/configForm";
import {
    ChoiceField,
    FormatFields,
    LetterScaleEditor,
    RoundingFields,
    ScaleFields,
    SpecialMarksEditor,
} from "./SettingsFields";

// The rules of a config: some types whose settings differ from the
// config's. Each changes only the groups checked; they start as the config's.

interface TypePickerProps {
    options: SelectOption[];
    selected: string[];
    taken: Set<string>; // in another rule
    onChange: (types: string[]) => void;
}

const TypePicker = ({ options, selected, taken, onChange }: TypePickerProps) => (
    <div className="flex flex-wrap gap-2">
        {options.map((option) => {
            const on = selected.includes(option.value);
            const elsewhere = taken.has(option.value);
            return (
                <button
                    key={option.value}
                    type="button"
                    className={`btn btn-sm ${on ? "btn-primary" : "btn-outline"}`}
                    disabled={elsewhere && !on}
                    title={elsewhere && !on ? "Ya está en otra regla" : undefined}
                    onClick={() =>
                        onChange(on ? selected.filter((type) => type !== option.value) : [...selected, option.value])
                    }>
                    {on && <span className="iconify lucide--check size-4"></span>}
                    {option.label}
                </button>
            );
        })}
    </div>
);

interface GroupPickerProps<G extends string> {
    groups: { group: G; label: string }[];
    selected: G[];
    onToggle: (group: G) => void;
}

const GroupPicker = <G extends string>({ groups, selected, onToggle }: GroupPickerProps<G>) => (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <span className="text-base-content/70 text-sm">Cambia:</span>
        {groups.map(({ group, label }) => (
            <label key={group} className="label cursor-pointer gap-2 py-1">
                <input
                    type="checkbox"
                    className="checkbox checkbox-primary checkbox-sm"
                    checked={selected.includes(group)}
                    onChange={() => onToggle(group)}
                />
                <span className="label-text">{label}</span>
            </label>
        ))}
    </div>
);

const SubHeading = ({ children }: { children: string }) => (
    <h4 className="text-base-content/70 mt-4 mb-1 text-xs font-semibold uppercase">{children}</h4>
);

const RuleShell = ({
    title,
    summary,
    onRemove,
    children,
}: {
    title: string;
    summary: string;
    onRemove?: () => void; // without it (in a modal), no remove button
    children: React.ReactNode;
}) => (
    <div className="border-base-300 rounded-box border p-4">
        <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
                <div className="font-medium">{title}</div>
                <div className="text-base-content/60 text-sm">{summary}</div>
            </div>
            {onRemove && (
                <button type="button" className="btn btn-ghost btn-sm text-error shrink-0" onClick={onRemove}>
                    <span className="iconify lucide--trash-2 size-4"></span>
                    Quitar regla
                </button>
            )}
        </div>
        {children}
    </div>
);

const toggle = <G,>(list: G[], item: G) =>
    list.includes(item) ? list.filter((value) => value !== item) : [...list, item];

const typesTitle = (options: SelectOption[], types: string[], empty: string) =>
    types.length ? types.map((type) => options.find((o) => o.value === type)?.label ?? type).join(", ") : empty;

interface TypeRuleCardProps {
    rule: TypeRuleForm;
    general: SettingsForm;
    taken: Set<string>;
    onChange: (rule: TypeRuleForm) => void;
    onRemove?: () => void;
}

export const TypeRuleCard = ({ rule, general, taken, onChange, onRemove }: TypeRuleCardProps) => {
    const patch = (settings: Partial<SettingsForm>) =>
        onChange({ ...rule, settings: { ...rule.settings, ...settings } });
    const toggleGroup = (group: TypeGroup) =>
        onChange({
            ...rule,
            groups: toggle(rule.groups, group),
            // Checked: it starts as the config's.
            settings: rule.groups.includes(group) ? rule.settings : copyGroups(rule.settings, general, [group]),
        });
    const merged = mergedSettings(general, rule);
    const has = (group: TypeGroup) => rule.groups.includes(group);
    return (
        <RuleShell
            title={typesTitle(COURSE_TYPE_OPTIONS, rule.course_types, "Elige los tipos de curso")}
            summary={rule.groups.length ? describeSettings(merged) : "Marca qué ajustes cambia"}
            onRemove={onRemove}>
            <TypePicker
                options={COURSE_TYPE_OPTIONS}
                selected={rule.course_types}
                taken={taken}
                onChange={(course_types) => onChange({ ...rule, course_types })}
            />
            <div className="mt-3">
                <GroupPicker groups={TYPE_RULE_GROUPS} selected={rule.groups} onToggle={toggleGroup} />
            </div>
            {has("rounding") && (
                <>
                    <SubHeading>Redondeo</SubHeading>
                    <RoundingFields settings={rule.settings} onChange={patch} />
                </>
            )}
            {has("format") && (
                <>
                    <SubHeading>Captura y presentación</SubHeading>
                    <FormatFields settings={rule.settings} onChange={patch} />
                </>
            )}
            {has("scale") && (
                <>
                    <SubHeading>Escala</SubHeading>
                    <ScaleFields settings={rule.settings} onChange={patch} />
                </>
            )}
            {has("letters") ? (
                <>
                    <SubHeading>Letras</SubHeading>
                    <LetterScaleEditor
                        rows={rule.settings.letter_scale}
                        onChange={(letter_scale) => patch({ letter_scale })}
                        captures={merged.capture_format === "LETTER"}
                        shows={merged.display_format !== "NUMERIC"}
                    />
                </>
            ) : (
                usesLetters(merged) && (
                    <p className="text-base-content/60 mt-3 text-sm">Usa las letras de los ajustes generales.</p>
                )
            )}
            {has("specials") && (
                <>
                    <SubHeading>Marcas especiales</SubHeading>
                    <SpecialMarksEditor
                        rows={rule.settings.special_marks}
                        onChange={(special_marks) => patch({ special_marks })}
                    />
                </>
            )}
        </RuleShell>
    );
};

interface TermRuleCardProps {
    rule: TermRuleForm;
    general: SettingsForm;
    taken: Set<string>;
    onChange: (rule: TermRuleForm) => void;
    onRemove?: () => void;
}

export const describeTermRule = (rule: TermRuleForm) => {
    const parts = [
        { INCREMENTAL: "Promedio incremental", COMPLETE: "Promedio completo" }[rule.average_mode as string] ??
            "Promedio total",
    ];
    if (rule.groups.includes("rounding")) parts.push(roundingText(rule.settings));
    if (rule.groups.includes("display")) parts.push(displayText(rule.settings));
    if (rule.groups.includes("letters")) parts.push("letras propias");
    if (rule.groups.length < TERM_RULE_GROUPS.length) parts.push("lo demás, como el curso");
    return parts.join(" · ");
};

export const TermRuleCard = ({ rule, general, taken, onChange, onRemove }: TermRuleCardProps) => {
    const patch = (settings: Partial<SettingsForm>) =>
        onChange({ ...rule, settings: { ...rule.settings, ...settings } });
    const toggleGroup = (group: TermGroup) =>
        onChange({
            ...rule,
            groups: toggle(rule.groups, group),
            settings: rule.groups.includes(group) ? rule.settings : copyGroups(rule.settings, general, [group]),
        });
    const has = (group: TermGroup) => rule.groups.includes(group);
    return (
        <RuleShell
            title={typesTitle(TERM_RULE_TYPE_OPTIONS, rule.term_types, "Elige los tipos de periodo")}
            summary={describeTermRule(rule)}
            onRemove={onRemove}>
            <TypePicker
                options={TERM_RULE_TYPE_OPTIONS}
                selected={rule.term_types}
                taken={taken}
                onChange={(term_types) => onChange({ ...rule, term_types })}
            />
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
                <ChoiceField
                    label="Promedio y ponderación mientras faltan calificaciones"
                    value={rule.average_mode}
                    options={AVERAGE_MODE_OPTIONS}
                    onChange={(value) => onChange({ ...rule, average_mode: value as TermRuleForm["average_mode"] })}
                    hint="Total: uno sin calificar cuenta como 0. Incremental: solo los calificados. Completo: sin calificación hasta tener todas."
                />
            </div>
            <div className="mt-3">
                <GroupPicker groups={TERM_RULE_GROUPS} selected={rule.groups} onToggle={toggleGroup} />
            </div>
            {has("rounding") && (
                <>
                    <SubHeading>Redondeo</SubHeading>
                    <RoundingFields settings={rule.settings} onChange={patch} />
                </>
            )}
            {has("display") && (
                <>
                    <SubHeading>Presentación</SubHeading>
                    <FormatFields settings={rule.settings} onChange={patch} displayOnly />
                </>
            )}
            {has("letters") && (
                <>
                    <SubHeading>Letras</SubHeading>
                    <LetterScaleEditor
                        rows={rule.settings.letter_scale}
                        onChange={(letter_scale) => patch({ letter_scale })}
                        captures={false}
                        shows
                    />
                </>
            )}
            <p className="text-base-content/60 mt-3 text-xs">
                El tipo de agregación (promedio, suma, ponderación…) y los pesos se definen en el periodo, con sus
                periodos dependientes. Sin escala propia: se calcula sobre la escala de cada curso.
            </p>
        </RuleShell>
    );
};
