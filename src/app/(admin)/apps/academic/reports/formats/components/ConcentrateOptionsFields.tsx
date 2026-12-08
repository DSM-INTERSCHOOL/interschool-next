"use client";

import { Classifier, ConcentrateOptions, RoundingOperation } from "@/interfaces/IAcademicReport";

import { CheckboxField, FieldShell, FormSection, SelectField } from "../../../components/FormFields";
import { ROUNDING_OPTIONS } from "../../../grade-configs/constants";
import { TERM_TYPE_OPTIONS } from "../../../terms/constants";
import {
    AVERAGES_FROM_OPTIONS,
    BASIS_OPTIONS,
    CLASSIFIER_LABELS,
    CLASSIFIER_SETS,
    DECIMALS_OPTIONS,
    LAYOUT_OPTIONS,
    ORDER_STUDENTS_OPTIONS,
    RANK_OPTIONS,
    SUBJECT_LABEL_OPTIONS,
    SUMMARY_OPTIONS,
    TERM_SELECTION_OPTIONS,
} from "../lib/formatForm";
import { TermsFields, toggle } from "./TermsFields";

interface ConcentrateOptionsFieldsProps {
    options: ConcentrateOptions;
    onChange: (options: ConcentrateOptions) => void;
    disabled?: boolean;
}

const ROUNDED_LEVELS: { key: Classifier | "GENERAL"; label: string }[] = [
    { key: "ACADEMY", label: "Promedio de cada academia" },
    { key: "CATEGORY", label: "Promedio de cada categoría" },
    { key: "GENERAL", label: "Promedio general" },
];

// A concentrado format's options (dataset academic.concentrate): its
// terms, the grouping of the subjects (academy and/or category, each with
// its average), each average's rounding (the same types as the grade
// configs), the general average's rule, the place and the summary rows.
export function ConcentrateOptionsFields({ options, onChange, disabled }: ConcentrateOptionsFieldsProps) {
    const set = <K extends keyof ConcentrateOptions>(key: K, value: ConcentrateOptions[K]) =>
        onChange({ ...options, [key]: value });
    const offered = options.classifiers ?? [];
    const defaults = options.classifiers_default ?? [];
    const setKey = offered.join(",");

    const setLevels = (value: string) => {
        const levels = (CLASSIFIER_SETS.find((item) => item.value === value)?.levels ?? []) as Classifier[];
        // the default ones among the new levels (all of them when none was)
        const kept = levels.filter((level) => defaults.includes(level));
        onChange({ ...options, classifiers: levels, classifiers_default: kept.length ? kept : levels });
    };

    const setRounding = (key: Classifier | "GENERAL", change: Partial<{ operation: string; decimals: number }>) =>
        set("rounding", {
            ...options.rounding,
            [key]: {
                ...options.rounding[key],
                ...change,
                operation: (change.operation ?? options.rounding[key].operation) as RoundingOperation,
            },
        });

    // only the averages that are printed with these levels
    const rounded = ROUNDED_LEVELS.filter((level) => level.key === "GENERAL" || offered.includes(level.key));

    return (
        <>
            <FormSection title="Periodos">
                <TermsFields
                    terms={options.terms}
                    selectionOptions={TERM_SELECTION_OPTIONS}
                    typeOptions={TERM_TYPE_OPTIONS}
                    onChange={(terms) => set("terms", terms)}
                    disabled={disabled}
                />
            </FormSection>

            <FormSection title="Agrupación de las materias">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                        label="Niveles que ofrece (el primero, el exterior)"
                        value={setKey}
                        options={CLASSIFIER_SETS.filter((item) => item.value)}
                        onChange={setLevels}
                        placeholder={CLASSIFIER_SETS.find((item) => !item.value)?.label}
                        hint="Cada nivel lleva una columna de promedio después de sus materias"
                        disabled={disabled}
                    />
                    {offered.length > 0 && (
                        <FieldShell label="Marcados al abrir el reporte">
                            <div className="flex flex-wrap gap-x-4">
                                {offered.map((level) => (
                                    <CheckboxField
                                        key={level}
                                        label={CLASSIFIER_LABELS[level] ?? level}
                                        checked={defaults.includes(level)}
                                        onChange={(checked) =>
                                            set(
                                                "classifiers_default",
                                                offered.filter((item) =>
                                                    item === level ? checked : defaults.includes(item),
                                                ),
                                            )
                                        }
                                        disabled={disabled}
                                    />
                                ))}
                            </div>
                            <CheckboxField
                                label="El usuario no puede cambiarlos"
                                checked={!!options.classifiers_fixed}
                                onChange={(checked) => set("classifiers_fixed", checked)}
                                disabled={disabled}
                            />
                        </FieldShell>
                    )}
                </div>
            </FormSection>

            <FormSection title="Redondeo de los promedios">
                <div className="overflow-x-auto">
                    <table className="table-sm table w-full max-w-2xl">
                        <thead>
                            <tr>
                                <th>Promedio</th>
                                <th>Redondeo</th>
                                <th>Decimales</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rounded.map((level) => (
                                <tr key={level.key}>
                                    <td className="text-sm">{level.label}</td>
                                    <td>
                                        <select
                                            className="select select-bordered select-sm w-full"
                                            value={options.rounding[level.key]?.operation ?? "HALF_UP"}
                                            onChange={(e) => setRounding(level.key, { operation: e.target.value })}
                                            disabled={disabled}
                                            aria-label={`Redondeo: ${level.label}`}>
                                            {ROUNDING_OPTIONS.map((option) => (
                                                <option key={option.value} value={option.value}>
                                                    {option.label}
                                                </option>
                                            ))}
                                        </select>
                                    </td>
                                    <td>
                                        <select
                                            className="select select-bordered select-sm w-24"
                                            value={String(options.rounding[level.key]?.decimals ?? 1)}
                                            onChange={(e) =>
                                                setRounding(level.key, { decimals: Number(e.target.value) })
                                            }
                                            disabled={disabled}
                                            aria-label={`Decimales: ${level.label}`}>
                                            {DECIMALS_OPTIONS.map((option) => (
                                                <option key={option.value} value={option.value}>
                                                    {option.label}
                                                </option>
                                            ))}
                                        </select>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="text-base-content/60 mt-1 text-xs">
                    Las calificaciones de cada materia salen como en el registro de calificaciones (su configuración:
                    letras, marcas especiales y aprobación).
                </p>
            </FormSection>

            <FormSection title="Promedios">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                        label="Promedio general y de cada grupo"
                        value={options.average_basis}
                        options={BASIS_OPTIONS}
                        onChange={(value) =>
                            set("average_basis", (value || "SUBJECTS") as ConcentrateOptions["average_basis"])
                        }
                        placeholder="Elige"
                        hint="De los grupos: el general promedia los promedios del primer nivel"
                        disabled={disabled}
                    />
                    {options.average_basis === "GROUPS" && (
                        <SelectField
                            label="Promedios de los grupos que se promedian"
                            value={options.averages_from}
                            options={AVERAGES_FROM_OPTIONS}
                            onChange={(value) =>
                                set("averages_from", (value || "ROUNDED") as ConcentrateOptions["averages_from"])
                            }
                            placeholder="Elige"
                            disabled={disabled}
                        />
                    )}
                    <CheckboxField
                        label="Solo las materias que cuentan en el promedio del plan de estudios"
                        checked={!!options.only_in_aggregation}
                        onChange={(checked) => set("only_in_aggregation", checked)}
                        disabled={disabled}
                    />
                </div>
            </FormSection>

            <FormSection title="Contenido">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                        label="Lugar"
                        value={options.rank ?? ""}
                        options={RANK_OPTIONS}
                        onChange={(value) => set("rank", (value || null) as ConcentrateOptions["rank"])}
                        placeholder="Sin columna de lugar"
                        hint="Por el promedio general, en cada periodo"
                        disabled={disabled}
                    />
                    <FieldShell label="Renglones de resumen (por periodo)">
                        <div className="flex flex-wrap gap-x-4">
                            {SUMMARY_OPTIONS.map((option) => (
                                <CheckboxField
                                    key={option.value}
                                    label={option.label}
                                    checked={(options.summary ?? []).includes(
                                        option.value as ConcentrateOptions["summary"][number],
                                    )}
                                    onChange={(checked) =>
                                        set(
                                            "summary",
                                            toggle(
                                                options.summary ?? [],
                                                option.value as ConcentrateOptions["summary"][number],
                                                checked,
                                            ),
                                        )
                                    }
                                    disabled={disabled}
                                />
                            ))}
                        </div>
                    </FieldShell>
                    <SelectField
                        label="Título de las columnas de materia"
                        value={options.subject_label}
                        options={SUBJECT_LABEL_OPTIONS}
                        onChange={(value) =>
                            set("subject_label", (value || "KEY") as ConcentrateOptions["subject_label"])
                        }
                        placeholder="Elige"
                        disabled={disabled}
                    />
                    <SelectField
                        label="Renglones"
                        value={options.layout}
                        options={LAYOUT_OPTIONS}
                        onChange={(value) => set("layout", (value || "STUDENT_TERMS") as ConcentrateOptions["layout"])}
                        placeholder="Elige"
                        disabled={disabled}
                    />
                    <SelectField
                        label="Orden de los alumnos"
                        value={options.order_by}
                        options={ORDER_STUDENTS_OPTIONS}
                        onChange={(value) =>
                            set("order_by", (value || "student_name") as ConcentrateOptions["order_by"])
                        }
                        placeholder="Elige"
                        disabled={disabled}
                    />
                </div>
                <p className="text-base-content/60 mt-1 text-xs">
                    Se imprime en hoja carta horizontal; si las columnas no caben, en varias hojas.
                </p>
            </FormSection>
        </>
    );
}
