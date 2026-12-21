"use client";

import { AcademicReportOptions, ReportColumn } from "@/interfaces/IAcademicReport";

import { CheckboxField, FieldShell, FormSection, SelectField, TextField } from "../../../components/FormFields";
import { ROUNDING_OPTIONS } from "../../../grade-configs/constants";
import { TERM_TYPE_OPTIONS } from "../../../terms/constants";
import {
    ACTA_FINAL_FALLBACK_OPTIONS,
    ACTA_LAYOUT_OPTIONS,
    DECIMALS_OPTIONS,
    LEVELS_OPTIONS,
    ORIENTATION_OPTIONS,
    TEACHER_ROLE_OPTIONS,
    TERM_SELECTION_OPTIONS,
} from "../lib/formatForm";
import { TermsFields, toggle } from "./TermsFields";

interface ActaOptionsFieldsProps {
    options: AcademicReportOptions;
    /** the dataset's columns: {field: default label} */
    fields: Record<string, string>;
    onChange: (options: AcademicReportOptions) => void;
    disabled?: boolean;
}

// An acta format's options (dataset academic.grades): the terms it prints,
// the columns it offers (in order, each shown or not unless the user
// changes it), how its rows go and its page.
export function ActaOptionsFields({ options, fields, onChange, disabled }: ActaOptionsFieldsProps) {
    const set = <K extends keyof AcademicReportOptions>(key: K, value: AcademicReportOptions[K]) =>
        onChange({ ...options, [key]: value });
    const columns = options.columns ?? [];
    // a row per student, the terms as columns: with the average and final columns
    const termColumns = options.layout === "TERM_COLUMNS";
    const average = options.average ?? { show: true, label: "Promedio" };
    const final = options.final ?? { show: true, label: "Final", fallback: "AVERAGE" as const };
    const rounding = options.rounding ?? { operation: "HALF_UP" as const, decimals: 1 };
    const offered = new Set(columns.map((column) => column.field));
    // the offered columns in their order, then the others
    const rows: { column: ReportColumn; offered: boolean }[] = [
        ...columns.map((column) => ({ column, offered: true })),
        ...Object.entries(fields)
            .filter(([field]) => !offered.has(field))
            .map(([field, label]) => ({ column: { field, label, default: false }, offered: false })),
    ];

    const setColumn = (field: string, change: Partial<ReportColumn>) =>
        set(
            "columns",
            columns.map((column) => (column.field === field ? { ...column, ...change } : column)),
        );
    const offer = (column: ReportColumn, yes: boolean) =>
        set(
            "columns",
            yes ? [...columns, { ...column, default: true }] : columns.filter((item) => item.field !== column.field),
        );
    const move = (index: number, step: number) => {
        const target = index + step;
        if (target < 0 || target >= columns.length) return;
        const next = [...columns];
        [next[index], next[target]] = [next[target], next[index]];
        set("columns", next);
    };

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

            <FormSection title="Columnas">
                <p className="text-base-content/60 mb-2 text-sm">
                    Las columnas que ofrece el acta, en su orden. Las marcadas como visibles salen si el usuario no las
                    cambia al imprimir.
                </p>
                <div className="overflow-x-auto">
                    <table className="table-sm table w-full">
                        <thead>
                            <tr>
                                <th>Ofrecer</th>
                                <th>Columna</th>
                                <th>Título en el acta</th>
                                <th>Visible por defecto</th>
                                <th className="text-right">Orden</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(({ column, offered: isOffered }) => {
                                const index = columns.findIndex((item) => item.field === column.field);
                                return (
                                    <tr key={column.field} className={isOffered ? "" : "text-base-content/50"}>
                                        <td>
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-primary checkbox-sm"
                                                checked={isOffered}
                                                disabled={disabled || (isOffered && columns.length === 1)}
                                                onChange={(e) => offer(column, e.target.checked)}
                                                aria-label={`Ofrecer ${fields[column.field] ?? column.field}`}
                                            />
                                        </td>
                                        <td className="text-sm">{fields[column.field] ?? column.field}</td>
                                        <td>
                                            <input
                                                className="input input-bordered input-sm w-full max-w-56"
                                                value={column.label}
                                                disabled={disabled || !isOffered}
                                                onChange={(e) => setColumn(column.field, { label: e.target.value })}
                                                aria-label="Título en el acta"
                                            />
                                        </td>
                                        <td>
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-sm"
                                                checked={isOffered && column.default !== false}
                                                disabled={disabled || !isOffered}
                                                onChange={(e) => setColumn(column.field, { default: e.target.checked })}
                                                aria-label="Visible por defecto"
                                            />
                                        </td>
                                        <td>
                                            {isOffered && (
                                                <div className="flex justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        className="btn btn-ghost btn-xs"
                                                        disabled={disabled || index === 0}
                                                        onClick={() => move(index, -1)}
                                                        title="Subir">
                                                        <span className="iconify lucide--arrow-up size-4"></span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-ghost btn-xs"
                                                        disabled={disabled || index === columns.length - 1}
                                                        onClick={() => move(index, 1)}
                                                        title="Bajar">
                                                        <span className="iconify lucide--arrow-down size-4"></span>
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </FormSection>

            <FormSection title="Contenido y página">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                        label="Renglones"
                        value={options.layout}
                        options={ACTA_LAYOUT_OPTIONS}
                        onChange={(value) =>
                            set("layout", (value || "STUDENT_TERMS") as AcademicReportOptions["layout"])
                        }
                        placeholder="Elige"
                        disabled={disabled}
                    />
                    <SelectField
                        label="Cursos"
                        value={options.levels}
                        options={LEVELS_OPTIONS}
                        onChange={(value) => set("levels", (value || "ROOT") as AcademicReportOptions["levels"])}
                        placeholder="Elige"
                        disabled={disabled}
                    />
                    <SelectField
                        label="Orientación de la hoja"
                        value={options.page?.orientation ?? "PORTRAIT"}
                        options={ORIENTATION_OPTIONS}
                        onChange={(value) => set("page", { ...options.page, orientation: value || "PORTRAIT" })}
                        placeholder="Elige"
                        disabled={disabled}
                    />
                    {termColumns && (
                        <>
                            <FieldShell
                                label="Columna de promedio"
                                hint="El promedio de los periodos impresos (sin el final), redondeado como se indica">
                                <CheckboxField
                                    label="Mostrar"
                                    checked={average.show}
                                    onChange={(checked) => set("average", { ...average, show: checked })}
                                    disabled={disabled}
                                />
                                {average.show && (
                                    <TextField
                                        label="Título"
                                        value={average.label}
                                        onChange={(value) => set("average", { ...average, label: value })}
                                        disabled={disabled}
                                    />
                                )}
                            </FieldShell>
                            <FieldShell
                                label="Columna final"
                                hint="La calificación del periodo final (calculada por su fórmula); sin columna final, el periodo final va como un periodo más">
                                <CheckboxField
                                    label="Mostrar"
                                    checked={final.show}
                                    onChange={(checked) => set("final", { ...final, show: checked })}
                                    disabled={disabled}
                                />
                                {final.show && (
                                    <>
                                        <TextField
                                            label="Título"
                                            value={final.label}
                                            onChange={(value) => set("final", { ...final, label: value })}
                                            disabled={disabled}
                                        />
                                        <SelectField
                                            label="Sin calificación final (o sin periodo final)"
                                            value={final.fallback}
                                            options={ACTA_FINAL_FALLBACK_OPTIONS}
                                            onChange={(value) =>
                                                set("final", {
                                                    ...final,
                                                    fallback: (value || "AVERAGE") as typeof final.fallback,
                                                })
                                            }
                                            placeholder="Elige"
                                            disabled={disabled}
                                        />
                                    </>
                                )}
                            </FieldShell>
                            {(average.show || (final.show && final.fallback === "AVERAGE")) && (
                                <div className="grid grid-cols-2 gap-3 md:col-span-2 md:max-w-xl">
                                    <SelectField
                                        label="Redondeo del promedio"
                                        value={rounding.operation}
                                        options={ROUNDING_OPTIONS}
                                        onChange={(value) =>
                                            set("rounding", {
                                                ...rounding,
                                                operation: (value || "HALF_UP") as typeof rounding.operation,
                                            })
                                        }
                                        placeholder="Elige"
                                        disabled={disabled}
                                    />
                                    <SelectField
                                        label="Decimales"
                                        value={String(rounding.decimals)}
                                        options={DECIMALS_OPTIONS}
                                        onChange={(value) =>
                                            set("rounding", { ...rounding, decimals: Number(value) || 0 })
                                        }
                                        placeholder="Elige"
                                        disabled={disabled}
                                    />
                                </div>
                            )}
                        </>
                    )}
                    <FieldShell label="Profesores en el encabezado" hint="Los roles de los profesores que se muestran">
                        <div className="flex flex-wrap gap-x-4">
                            {TEACHER_ROLE_OPTIONS.map((role) => (
                                <CheckboxField
                                    key={role.value}
                                    label={role.label}
                                    checked={(options.teacher_roles ?? []).includes(role.value)}
                                    onChange={(checked) =>
                                        set("teacher_roles", toggle(options.teacher_roles ?? [], role.value, checked))
                                    }
                                    disabled={disabled}
                                />
                            ))}
                        </div>
                    </FieldShell>
                </div>
            </FormSection>
        </>
    );
}
