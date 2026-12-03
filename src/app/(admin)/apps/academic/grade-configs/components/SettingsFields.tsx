import { KeyboardEvent, useState } from "react";

import { SelectOption } from "../../hooks/useAcademicOptions";
import {
    CAPTURE_OPTIONS,
    DISPLAY_OPTIONS,
    FAILING_ROUNDING_HELP,
    FAILING_ROUNDING_OPTIONS,
    ROUNDING_OPTIONS,
    SPECIAL_EFFECT_OPTIONS,
} from "../constants";
import { LetterRow, SettingsForm, SpecialRow, emptyLetter, emptySpecial } from "../lib/configForm";

// The fields of a group of grade settings, for the config and its rules.

type Patch = (patch: Partial<SettingsForm>) => void;

interface ChoiceFieldProps {
    label: string;
    value: string;
    options: SelectOption[];
    onChange: (value: string) => void;
    hint?: string;
}

// A select that always has a value (no empty option).
export const ChoiceField = ({ label, value, options, onChange, hint }: ChoiceFieldProps) => (
    <div className="form-control">
        <label className="label">
            <span className="label-text">{label}</span>
        </label>
        <select className="select select-bordered w-full" value={value} onChange={(e) => onChange(e.target.value)}>
            {options.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
        {hint && <span className="text-base-content/60 mt-1 text-xs">{hint}</span>}
    </div>
);

const MAX_DECIMALS = 4;

// A number of decimals, 0 to MAX_DECIMALS: its arrows stop there, and signs,
// points and exponents can't be typed.
const DecimalsField = ({
    label,
    value,
    onChange,
    hint,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    hint?: string;
}) => (
    <div className="form-control">
        <label className="label">
            <span className="label-text">{label}</span>
        </label>
        <input
            type="number"
            className="input input-bordered w-full"
            min={0}
            max={MAX_DECIMALS}
            step={1}
            inputMode="numeric"
            value={value}
            onKeyDown={(e) => ["-", "+", "e", "E", ".", ","].includes(e.key) && e.preventDefault()}
            onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "");
                onChange(digits === "" ? "" : String(Math.min(Number(digits), MAX_DECIMALS)));
            }}
        />
        {hint && <span className="text-base-content/60 mt-1 text-xs">{hint}</span>}
    </div>
);

// How a failing result is rounded, with a help of what each option does.
const FailingRoundingField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => {
    const [helpOpen, setHelpOpen] = useState(false);
    return (
        <div className="form-control">
            <label className="label">
                <span className="label-text">Reprobadas</span>
            </label>
            <div className="flex items-center gap-1">
                <select
                    className="select select-bordered w-full"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}>
                    {FAILING_ROUNDING_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-circle shrink-0"
                    title="¿Qué hace cada opción?"
                    aria-label="¿Qué hace cada opción?"
                    onClick={() => setHelpOpen(true)}>
                    <span className="iconify lucide--circle-help size-4"></span>
                </button>
            </div>
            <span className="text-base-content/60 mt-1 text-xs">
                Para un resultado menor a la mínima aprobatoria (antes de redondear).
            </span>
            {helpOpen && (
                <div className="modal modal-open" role="dialog" aria-label="Redondeo de reprobadas">
                    <div className="modal-box max-w-lg">
                        <h3 className="font-semibold">Redondeo de reprobadas</h3>
                        <p className="text-base-content/70 mt-1 text-xs">
                            Se aplica a las calificaciones calculadas (de sub-cursos, sub-periodos o fórmulas) que
                            quedan por debajo de la mínima aprobatoria antes de redondear. Ejemplos con escala 0–10 que
                            aprueba con 6.
                        </p>
                        <dl className="mt-3 space-y-2 text-xs">
                            {FAILING_ROUNDING_HELP.map((item) => (
                                <div key={item.label}>
                                    <dt className="font-semibold">{item.label}</dt>
                                    <dd className="text-base-content/80">{item.text}</dd>
                                    <dd className="text-base-content/60 font-mono">{item.example}</dd>
                                </div>
                            ))}
                        </dl>
                        <div className="modal-action">
                            <button type="button" className="btn btn-sm" onClick={() => setHelpOpen(false)}>
                                Cerrar
                            </button>
                        </div>
                    </div>
                    <div className="modal-backdrop" onClick={() => setHelpOpen(false)}></div>
                </div>
            )}
        </div>
    );
};

export const RoundingFields = ({ settings, onChange }: { settings: SettingsForm; onChange: Patch }) => (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <ChoiceField
            label="Redondeo"
            value={settings.rounding_operation}
            options={ROUNDING_OPTIONS}
            onChange={(value) => onChange({ rounding_operation: value as SettingsForm["rounding_operation"] })}
            hint="Del resultado de promediar (o sumar) los sub-cursos o sub-periodos."
        />
        <DecimalsField
            label="Decimales"
            value={settings.rounding_decimals}
            onChange={(value) => onChange({ rounding_decimals: value })}
        />
        <FailingRoundingField
            value={settings.failing_rounding}
            onChange={(value) => onChange({ failing_rounding: value as SettingsForm["failing_rounding"] })}
        />
        {settings.failing_rounding === "CONSTANTE" && (
            <div className="form-control">
                <label className="label">
                    <span className="label-text">Valor de las reprobadas</span>
                </label>
                <input
                    type="text"
                    className="input input-bordered w-full font-mono uppercase"
                    value={settings.failing_constant}
                    maxLength={10}
                    placeholder="Ej. RR o 5"
                    onChange={(e) => onChange({ failing_constant: e.target.value })}
                />
                <span className="text-base-content/60 mt-1 text-xs">
                    Reemplaza la calificación calculada: un número de la escala o el código de una marca especial
                    (cuenta como su efecto).
                </span>
            </div>
        )}
    </div>
);

export const FormatFields = ({
    settings,
    onChange,
    displayOnly,
}: {
    settings: SettingsForm;
    onChange: Patch;
    displayOnly?: boolean;
}) => (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {!displayOnly && (
            <ChoiceField
                label="Se captura con"
                value={settings.capture_format}
                options={CAPTURE_OPTIONS}
                onChange={(value) => onChange({ capture_format: value as SettingsForm["capture_format"] })}
            />
        )}
        {!displayOnly && settings.capture_format === "NUMERIC" && (
            <DecimalsField
                label="Decimales al capturar"
                value={settings.capture_decimals}
                onChange={(value) => onChange({ capture_decimals: value })}
                hint="0: solo enteros. Lo calculado usa los decimales del redondeo."
            />
        )}
        <ChoiceField
            label="Se muestra con"
            value={settings.display_format}
            options={DISPLAY_OPTIONS}
            onChange={(value) => onChange({ display_format: value as SettingsForm["display_format"] })}
            hint={displayOnly ? undefined : "En la captura, boletas y actas."}
        />
    </div>
);

// A grade of the scale: 0 or more, decimals allowed. Its arrows stop at 0,
// signs and exponents can't be typed and a pasted "-" is dropped.
const nonNegative = {
    type: "number",
    min: 0,
    step: "any",
    inputMode: "decimal",
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => ["-", "+", "e", "E"].includes(e.key) && e.preventDefault(),
} as const;

const withoutSign = (value: string) => value.replace(/[-+eE]/g, "");

const GradeField = ({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
}) => (
    <div className="form-control">
        <label className="label">
            <span className="label-text">{label}</span>
        </label>
        <input
            {...nonNegative}
            className="input input-bordered w-full"
            value={value}
            onChange={(e) => onChange(withoutSign(e.target.value))}
        />
    </div>
);

export const ScaleFields = ({ settings, onChange }: { settings: SettingsForm; onChange: Patch }) => (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <GradeField
            label="Calificación mínima"
            value={settings.min_grade}
            onChange={(value) => onChange({ min_grade: value })}
        />
        <GradeField
            label="Calificación máxima"
            value={settings.max_grade}
            onChange={(value) => onChange({ max_grade: value })}
        />
        <GradeField
            label="Mínima aprobatoria"
            value={settings.min_passed_grade}
            onChange={(value) => onChange({ min_passed_grade: value })}
        />
    </div>
);

const cellInput = "input input-bordered input-sm w-full";

const replaceAt = <T,>(rows: T[], index: number, row: T) => rows.map((current, i) => (i === index ? row : current));

const removeAt = <T,>(rows: T[], index: number) => rows.filter((_, i) => i !== index);

interface LetterScaleEditorProps {
    rows: LetterRow[];
    onChange: (rows: LetterRow[]) => void;
    // How the settings that use these letters capture and show grades, for
    // the hints (several when rules use them).
    captures: boolean;
    shows: boolean;
}

export const LetterScaleEditor = ({ rows, onChange, captures, shows }: LetterScaleEditorProps) => {
    const set = (index: number, patch: Partial<LetterRow>) =>
        onChange(replaceAt(rows, index, { ...rows[index], ...patch }));
    return (
        <div>
            <div className="overflow-x-auto">
                <table className="table-sm table w-full max-w-2xl">
                    <thead>
                        <tr>
                            <th className="w-24">Letra</th>
                            <th>Vale al capturarla</th>
                            <th>Se muestra desde</th>
                            <th>hasta</th>
                            <th className="w-10"></th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="text-base-content/60 py-4 text-center text-sm">
                                    Sin letras
                                </td>
                            </tr>
                        ) : (
                            rows.map((row, index) => (
                                <tr key={index}>
                                    <td>
                                        <input
                                            className={`${cellInput} uppercase`}
                                            value={row.letter}
                                            maxLength={3}
                                            placeholder="A"
                                            onChange={(e) => set(index, { letter: e.target.value })}
                                            aria-label="Letra"
                                        />
                                    </td>
                                    <td>
                                        <input
                                            className={cellInput}
                                            {...nonNegative}
                                            value={row.value}
                                            placeholder={captures ? "Ej. 10" : "—"}
                                            onChange={(e) => set(index, { value: withoutSign(e.target.value) })}
                                            aria-label={`Valor de ${row.letter}`}
                                        />
                                    </td>
                                    <td>
                                        <input
                                            className={cellInput}
                                            {...nonNegative}
                                            value={row.min_value}
                                            placeholder={shows ? "Ej. 9" : "—"}
                                            onChange={(e) => set(index, { min_value: withoutSign(e.target.value) })}
                                            aria-label={`Desde de ${row.letter}`}
                                        />
                                    </td>
                                    <td>
                                        <input
                                            className={cellInput}
                                            {...nonNegative}
                                            value={row.max_value}
                                            placeholder={shows ? "Ej. 10" : "—"}
                                            onChange={(e) => set(index, { max_value: withoutSign(e.target.value) })}
                                            aria-label={`Hasta de ${row.letter}`}
                                        />
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            className="btn btn-ghost btn-xs text-error"
                                            title="Quitar letra"
                                            onClick={() => onChange(removeAt(rows, index))}>
                                            <span className="iconify lucide--x size-4"></span>
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
            <ul className="text-base-content/60 mt-2 list-disc space-y-0.5 pl-5 text-xs">
                {captures && (
                    <li>
                        <b>Vale al capturarla:</b> el número con que cuenta en los promedios. Si ninguna letra tiene
                        número ni rango, la escala es solo de letras y no se promedia.
                    </li>
                )}
                {shows && (
                    <li>
                        <b>Desde–hasta:</b> los números que se muestran con la letra (desde incluido, hasta excluido; la
                        máxima de la escala se incluye). Deben cubrir la escala sin huecos.
                    </li>
                )}
            </ul>
            <button
                type="button"
                className="btn btn-ghost btn-sm mt-2"
                onClick={() => onChange([...rows, emptyLetter()])}>
                <span className="iconify lucide--plus size-4"></span>
                Agregar letra
            </button>
        </div>
    );
};

const PRESET_SPECIALS: SpecialRow[] = [
    { code: "NP", label: "No presentó", effect: "ZERO" },
    { code: "EX", label: "Exento", effect: "EXCLUDE" },
];

export const SpecialMarksEditor = ({
    rows,
    onChange,
}: {
    rows: SpecialRow[];
    onChange: (rows: SpecialRow[]) => void;
}) => {
    const set = (index: number, patch: Partial<SpecialRow>) =>
        onChange(replaceAt(rows, index, { ...rows[index], ...patch }));
    return (
        <div>
            {rows.length > 0 && (
                <div className="overflow-x-auto">
                    <table className="table-sm table w-full max-w-2xl">
                        <thead>
                            <tr>
                                <th className="w-24">Código</th>
                                <th>Descripción</th>
                                <th>En el promedio</th>
                                <th className="w-10"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, index) => (
                                <tr key={index}>
                                    <td>
                                        <input
                                            className={`${cellInput} uppercase`}
                                            value={row.code}
                                            maxLength={3}
                                            placeholder="NP"
                                            onChange={(e) => set(index, { code: e.target.value })}
                                            aria-label="Código"
                                        />
                                    </td>
                                    <td>
                                        <input
                                            className={cellInput}
                                            value={row.label}
                                            placeholder="No presentó"
                                            onChange={(e) => set(index, { label: e.target.value })}
                                            aria-label={`Descripción de ${row.code}`}
                                        />
                                    </td>
                                    <td>
                                        <select
                                            className="select select-bordered select-sm w-full"
                                            value={row.effect}
                                            onChange={(e) =>
                                                set(index, { effect: e.target.value as SpecialRow["effect"] })
                                            }
                                            aria-label={`Efecto de ${row.code}`}>
                                            {SPECIAL_EFFECT_OPTIONS.map((option) => (
                                                <option key={option.value} value={option.value}>
                                                    {option.label}
                                                </option>
                                            ))}
                                        </select>
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            className="btn btn-ghost btn-xs text-error"
                                            title="Quitar marca"
                                            onClick={() => onChange(removeAt(rows, index))}>
                                            <span className="iconify lucide--x size-4"></span>
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <p className="text-base-content/60 mt-2 text-xs">
                Códigos que se capturan en lugar de una calificación, con números o con letras.{" "}
                <b>Cuenta como la mínima</b>: vale la calificación mínima de la escala. <b>No cuenta</b>: se deja fuera
                del promedio (si todos los sub-cursos la tienen, el curso tampoco cuenta).
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
                <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onChange([...rows, emptySpecial()])}>
                    <span className="iconify lucide--plus size-4"></span>
                    Agregar marca
                </button>
                {rows.length === 0 && (
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onChange(PRESET_SPECIALS.map((row) => ({ ...row })))}>
                        <span className="iconify lucide--wand-sparkles size-4"></span>
                        Agregar NP y EX
                    </button>
                )}
            </div>
        </div>
    );
};
