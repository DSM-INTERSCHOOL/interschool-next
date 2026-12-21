"use client";

import {
    Classifier,
    ConcentrateField,
    ReportCardOptions,
    ReportCardTermColumn,
    RoundingOperation,
} from "@/interfaces/IAcademicReport";

import { CheckboxField, FieldShell, FormSection, SelectField, TextField } from "../../../components/FormFields";
import { ROUNDING_OPTIONS } from "../../../grade-configs/constants";
import {
    CLASSIFIER_LABELS,
    CLASSIFIER_SETS,
    DECIMALS_OPTIONS,
    ORDER_STUDENTS_OPTIONS,
    ORIENTATION_OPTIONS,
    SUBCOURSE_SECTION_OPTIONS,
    SUBJECT_LABEL_OPTIONS,
} from "../lib/formatForm";

interface ReportCardOptionsFieldsProps {
    options: ReportCardOptions;
    onChange: (options: ReportCardOptions) => void;
    disabled?: boolean;
}

type RoundedLevel = keyof ReportCardOptions["rounding"];

const ROUNDED_LEVELS: { key: RoundedLevel; label: string }[] = [
    { key: "FINAL", label: "Final de cada materia (cuando se calcula)" },
    { key: "SECTION", label: "Promedio de cada grupo de materias" },
    { key: "GENERAL", label: "Promedio general" },
];

// the fields a term can show per subject, in the order they're printed (the grade always)
const TERM_FIELDS: { field: ConcentrateField["field"]; label: string }[] = [
    { field: "mark", label: "Calificación" },
    { field: "absence", label: "Faltas" },
    { field: "behavior", label: "Disciplina" },
    { field: "extra1", label: "Extra 1" },
    { field: "extra2", label: "Extra 2" },
    { field: "extra3", label: "Extra 3" },
];
const MARK_COLUMN: ConcentrateField = { field: "mark", label: "Calificación", default: true };

const PUBLICATION_OPTIONS = [
    { value: "PUBLISHED", label: "Los publicados a la fecha de impresión" },
    { value: "ALL", label: "Todos (también los no publicados)" },
];
const LEVEL_OPTIONS = [0, 1, 2, 3, 4].map((level) => ({
    value: String(level),
    label: level === 0 ? "Solo las materias" : `Materias y ${level} nivel${level === 1 ? "" : "es"} de subcursos`,
}));
const FALLBACK_OPTIONS = [
    { value: "AVERAGE", label: "El promedio de los periodos mostrados" },
    { value: "NONE", label: "Vacía" },
];
const COMMENT_OPTIONS = [
    { value: "feedback", label: "La retroalimentación de cada materia" },
    { value: "note", label: "Las notas de cada materia" },
];

// A boleta format's options (dataset academic.report_card): the terms
// shown, the grouping of the subjects (each group with its average), the
// sub-courses below each subject, the fields per term, the final column,
// the roundings, the comments and the page (orientation, signatures, stub).
export function ReportCardOptionsFields({ options, onChange, disabled }: ReportCardOptionsFieldsProps) {
    const set = <K extends keyof ReportCardOptions>(key: K, value: ReportCardOptions[K]) =>
        onChange({ ...options, [key]: value });
    const offered = options.classifiers ?? [];
    const defaults = options.classifiers_default ?? [];
    const page = options.page ?? { orientation: "PORTRAIT", signatures: [], stub: false };
    const signatures = page.signatures ?? [];

    const setLevels = (value: string) => {
        const levels = (CLASSIFIER_SETS.find((item) => item.value === value)?.levels ?? []) as Classifier[];
        const kept = levels.filter((level) => defaults.includes(level));
        onChange({ ...options, classifiers: levels, classifiers_default: kept.length ? kept : levels.slice(0, 1) });
    };

    const setRounding = (key: RoundedLevel, change: Partial<{ operation: string; decimals: number }>) =>
        set("rounding", {
            ...options.rounding,
            [key]: {
                ...options.rounding[key],
                ...change,
                operation: (change.operation ?? options.rounding[key].operation) as RoundingOperation,
            },
        });

    const fieldColumns = options.columns?.length ? options.columns : [MARK_COLUMN];
    const fieldColumn = (field: string) => fieldColumns.find((column) => column.field === field);
    const setFieldColumn = (field: ConcentrateField["field"], change: Partial<ConcentrateField> | null) => {
        const current = fieldColumn(field);
        const next = TERM_FIELDS.flatMap(({ field: each, label }) => {
            const found = fieldColumn(each);
            if (each !== field) return found ? [found] : [];
            if (change === null) return [];
            return [{ ...(current ?? { field, label, default: false }), ...change }];
        });
        set("columns", next);
    };

    // the term columns, fixed by the format
    const termColumns = options.term_columns ?? [];
    const setTermColumns = (next: ReportCardTermColumn[]) => set("term_columns", next.length ? next : null);
    const setTermColumn = (index: number, change: Partial<ReportCardTermColumn>) =>
        setTermColumns(termColumns.map((column, i) => (i === index ? { ...column, ...change } : column)));
    const moveTermColumn = (index: number, step: number) => {
        const next = [...termColumns];
        const [moved] = next.splice(index, 1);
        next.splice(index + step, 0, moved);
        setTermColumns(next);
    };

    const setPage = (change: Partial<ReportCardOptions["page"]>) => set("page", { ...page, ...change });
    const setSignature = (index: number, change: Partial<{ label: string; name: string | null }>) =>
        setPage({
            signatures: signatures.map((signature, i) => (i === index ? { ...signature, ...change } : signature)),
        });

    return (
        <>
            <FormSection title="Periodos">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                        label="Periodos que se llenan"
                        value={options.publication}
                        options={PUBLICATION_OPTIONS}
                        onChange={(value) =>
                            set("publication", (value || "PUBLISHED") as ReportCardOptions["publication"])
                        }
                        placeholder="Elige"
                        hint="Por su fecha de publicación (o todos al emitir ignorando la fecha)."
                        disabled={disabled}
                    />
                </div>
                <FieldShell
                    label="Columnas de periodos"
                    className="mt-3"
                    hint={
                        termColumns.length
                            ? "Siempre salen todas, en este orden; se llenan conforme se publican los periodos. Un periodo que aún no existe sale vacío."
                            : "Sin columnas: salen los periodos del nivel (los subperiodos bajo su periodo)."
                    }>
                    <div className="space-y-2">
                        {termColumns.map((column, index) => (
                            <div key={index} className="flex flex-wrap items-center gap-2">
                                <input
                                    className="input input-bordered input-sm w-28"
                                    value={column.term_id}
                                    placeholder="Periodo (clave)"
                                    onChange={(e) => setTermColumn(index, { term_id: e.target.value })}
                                    disabled={disabled}
                                    aria-label={`Columna ${index + 1}: clave del periodo`}
                                />
                                <input
                                    className="input input-bordered input-sm w-56"
                                    value={column.label}
                                    placeholder="Encabezado"
                                    onChange={(e) => setTermColumn(index, { label: e.target.value })}
                                    disabled={disabled}
                                    aria-label={`Columna ${index + 1}: encabezado`}
                                />
                                <input
                                    className="input input-bordered input-sm w-48"
                                    value={column.group ?? ""}
                                    placeholder="Agrupa bajo (opcional)"
                                    onChange={(e) => setTermColumn(index, { group: e.target.value || null })}
                                    disabled={disabled}
                                    aria-label={`Columna ${index + 1}: encabezado que la agrupa`}
                                />
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => moveTermColumn(index, -1)}
                                    disabled={disabled || index === 0}
                                    aria-label={`Subir columna ${index + 1}`}>
                                    <span className="iconify lucide--arrow-up size-4"></span>
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => moveTermColumn(index, 1)}
                                    disabled={disabled || index === termColumns.length - 1}
                                    aria-label={`Bajar columna ${index + 1}`}>
                                    <span className="iconify lucide--arrow-down size-4"></span>
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => setTermColumns(termColumns.filter((_, i) => i !== index))}
                                    disabled={disabled}
                                    aria-label={`Quitar columna ${index + 1}`}>
                                    <span className="iconify lucide--trash-2 size-4"></span>
                                </button>
                            </div>
                        ))}
                        <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() =>
                                setTermColumns([
                                    ...termColumns,
                                    { term_id: String(termColumns.length + 1), label: "", group: null },
                                ])
                            }
                            disabled={disabled}>
                            <span className="iconify lucide--plus size-4"></span>
                            Agregar columna
                        </button>
                    </div>
                </FieldShell>
            </FormSection>

            <FormSection title="Materias">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                        label="Agrupación que ofrece (el primero, el exterior)"
                        value={offered.join(",")}
                        options={CLASSIFIER_SETS.filter((item) => item.value)}
                        onChange={setLevels}
                        placeholder="Sin agrupar (solo el promedio general)"
                        hint="Cada grupo lleva un renglón de promedio después de sus materias"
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
                    <FieldShell label="Subcursos (filas debajo de cada materia)">
                        <select
                            className="select select-bordered select-sm w-full"
                            value={String(options.max_level ?? 0)}
                            onChange={(e) => set("max_level", Number(e.target.value))}
                            disabled={disabled}
                            aria-label="Subcursos">
                            {LEVEL_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                        <CheckboxField
                            label="El usuario no puede cambiarlo"
                            checked={!!options.max_level_fixed}
                            onChange={(checked) => set("max_level_fixed", checked)}
                            disabled={disabled}
                        />
                    </FieldShell>
                    {(options.max_level ?? 0) > 0 && (
                        <SelectField
                            label="Subcursos con otra categoría"
                            value={options.subcourse_sections ?? "PARENT"}
                            options={SUBCOURSE_SECTION_OPTIONS}
                            onChange={(value) =>
                                set(
                                    "subcourse_sections",
                                    (value || "PARENT") as NonNullable<ReportCardOptions["subcourse_sections"]>,
                                )
                            }
                            placeholder="Elige"
                            disabled={disabled}
                        />
                    )}
                    <SelectField
                        label="Nombre de las materias"
                        value={options.subject_label}
                        options={SUBJECT_LABEL_OPTIONS}
                        onChange={(value) =>
                            set("subject_label", (value || "NAME") as ReportCardOptions["subject_label"])
                        }
                        placeholder="Elige"
                        disabled={disabled}
                    />
                </div>
            </FormSection>

            <FormSection title="Columnas por periodo">
                <div className="overflow-x-auto">
                    <table className="table-sm table w-full max-w-2xl">
                        <thead>
                            <tr>
                                <th>Ofrece</th>
                                <th>Título</th>
                                <th>Marcada al abrir</th>
                            </tr>
                        </thead>
                        <tbody>
                            {TERM_FIELDS.map(({ field, label }) => {
                                const column = fieldColumn(field);
                                const mark = field === "mark";
                                return (
                                    <tr key={field}>
                                        <td>
                                            <label className="label cursor-pointer justify-start gap-2">
                                                <input
                                                    type="checkbox"
                                                    className="checkbox checkbox-primary checkbox-sm"
                                                    checked={mark || !!column}
                                                    onChange={(e) =>
                                                        setFieldColumn(field, e.target.checked ? {} : null)
                                                    }
                                                    disabled={disabled || mark}
                                                />
                                                <span className="label-text">{label}</span>
                                            </label>
                                        </td>
                                        <td>
                                            <input
                                                className="input input-bordered input-sm w-full"
                                                value={column?.label ?? (mark ? MARK_COLUMN.label : "")}
                                                placeholder={label}
                                                onChange={(e) => setFieldColumn(field, { label: e.target.value })}
                                                disabled={disabled || (!mark && !column)}
                                                aria-label={`Título: ${label}`}
                                            />
                                        </td>
                                        <td>
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-sm"
                                                checked={mark || (!!column && column.default !== false)}
                                                onChange={(e) => setFieldColumn(field, { default: e.target.checked })}
                                                disabled={disabled || mark || !column}
                                                aria-label={`Marcada al abrir: ${label}`}
                                            />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <p className="text-base-content/60 mt-1 text-xs">
                    Con más de una, cada periodo lleva una columna por campo bajo su nombre. Con las faltas se agrega su
                    total por materia.
                </p>
            </FormSection>

            <FormSection title="Final y promedios">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <CheckboxField
                        label="Columna final"
                        checked={options.final.show}
                        onChange={(checked) => set("final", { ...options.final, show: checked })}
                        hint="La calificación del periodo final del historial, cuando está publicado"
                        disabled={disabled}
                    />
                    {options.final.show && (
                        <>
                            <TextField
                                label="Título de la columna final"
                                value={options.final.label}
                                onChange={(value) => set("final", { ...options.final, label: value })}
                                disabled={disabled}
                            />
                            <SelectField
                                label="Mientras el final no se publica (o no hay periodo final)"
                                value={options.final.fallback}
                                options={FALLBACK_OPTIONS}
                                onChange={(value) =>
                                    set("final", {
                                        ...options.final,
                                        fallback: (value || "AVERAGE") as ReportCardOptions["final"]["fallback"],
                                    })
                                }
                                placeholder="Elige"
                                hint="De los periodos exteriores (un bimestre, no sus meses)"
                                disabled={disabled}
                            />
                        </>
                    )}
                    <FieldShell label="Renglones de promedio">
                        <CheckboxField
                            label="Promedio de cada grupo de materias"
                            checked={options.averages.section}
                            onChange={(checked) => set("averages", { ...options.averages, section: checked })}
                            disabled={disabled}
                        />
                        <CheckboxField
                            label="Promedio general"
                            checked={options.averages.general}
                            onChange={(checked) => set("averages", { ...options.averages, general: checked })}
                            disabled={disabled}
                        />
                    </FieldShell>
                    <CheckboxField
                        label="Solo las materias que cuentan en el promedio del plan de estudios"
                        checked={!!options.only_in_aggregation}
                        onChange={(checked) => set("only_in_aggregation", checked)}
                        disabled={disabled}
                    />
                </div>
                <div className="mt-3 overflow-x-auto">
                    <table className="table-sm table w-full max-w-2xl">
                        <thead>
                            <tr>
                                <th>Valor</th>
                                <th>Redondeo</th>
                                <th>Decimales</th>
                            </tr>
                        </thead>
                        <tbody>
                            {ROUNDED_LEVELS.map((level) => (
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
            </FormSection>

            <FormSection title="Observaciones">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                        label="Observaciones de cada periodo"
                        value={options.comments.field ?? ""}
                        options={COMMENT_OPTIONS}
                        onChange={(value) =>
                            set("comments", {
                                ...options.comments,
                                field: (value || null) as ReportCardOptions["comments"]["field"],
                            })
                        }
                        placeholder="Sin observaciones"
                        hint="Por materia, en el orden de la boleta"
                        disabled={disabled}
                    />
                </div>
            </FormSection>

            <FormSection title="Página">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                        label="Orientación"
                        value={page.orientation}
                        options={ORIENTATION_OPTIONS}
                        onChange={(value) =>
                            setPage({ orientation: (value || "PORTRAIT") as ReportCardOptions["page"]["orientation"] })
                        }
                        placeholder="Elige"
                        hint="Vertical pasa a horizontal sola cuando los periodos no caben"
                        disabled={disabled}
                    />
                    <TextField
                        label="Texto bajo el título"
                        value={page.subtitle ?? ""}
                        onChange={(value) => setPage({ subtitle: value || null })}
                        placeholder="CCT 09PPR0000X"
                        disabled={disabled}
                    />
                    <SelectField
                        label="Orden de los alumnos"
                        value={options.order_by}
                        options={ORDER_STUDENTS_OPTIONS}
                        onChange={(value) =>
                            set("order_by", (value || "student_name") as ReportCardOptions["order_by"])
                        }
                        placeholder="Elige"
                        disabled={disabled}
                    />
                    <CheckboxField
                        label="Talón para recortar (comprobante de entrega)"
                        checked={!!page.stub}
                        onChange={(checked) => setPage({ stub: checked })}
                        disabled={disabled}
                    />
                </div>
                <FieldShell label="Firmas (hasta 4, lado a lado)" className="mt-3">
                    <div className="space-y-2">
                        {signatures.map((signature, index) => (
                            <div key={index} className="flex flex-wrap items-center gap-2">
                                <input
                                    className="input input-bordered input-sm w-56"
                                    value={signature.label}
                                    placeholder="Dirección"
                                    onChange={(e) => setSignature(index, { label: e.target.value })}
                                    disabled={disabled}
                                    aria-label={`Firma ${index + 1}: cargo`}
                                />
                                <input
                                    className="input input-bordered input-sm w-72"
                                    value={signature.name ?? ""}
                                    placeholder="Nombre (opcional)"
                                    onChange={(e) => setSignature(index, { name: e.target.value || null })}
                                    disabled={disabled}
                                    aria-label={`Firma ${index + 1}: nombre`}
                                />
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => setPage({ signatures: signatures.filter((_, i) => i !== index) })}
                                    disabled={disabled}
                                    aria-label={`Quitar firma ${index + 1}`}>
                                    <span className="iconify lucide--trash-2 size-4"></span>
                                </button>
                            </div>
                        ))}
                        {signatures.length < 4 && (
                            <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => setPage({ signatures: [...signatures, { label: "", name: null }] })}
                                disabled={disabled}>
                                <span className="iconify lucide--plus size-4"></span>
                                Agregar firma
                            </button>
                        )}
                    </div>
                </FieldShell>
            </FormSection>
        </>
    );
}
