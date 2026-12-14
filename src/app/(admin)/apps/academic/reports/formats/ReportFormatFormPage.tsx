"use client";

import { useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import {
    AcademicReportOptions,
    ClassListOptions,
    ConcentrateOptions,
    DatasetInfo,
    ReportCardOptions,
    ReportFormatRead,
    ReportOutput,
} from "@/interfaces/IAcademicReport";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    createReportFormat,
    getReportFormat,
    listDatasets,
    updateReportFormat,
} from "@/services/academicReport.service";

import {
    CheckboxField,
    ErrorAlert,
    FieldShell,
    FormSection,
    SelectField,
    TextField,
} from "../../components/FormFields";
import { useAcademicOptions } from "../../hooks/useAcademicOptions";
import { ActaOptionsFields } from "./components/ActaOptionsFields";
import { ClassListOptionsFields } from "./components/ClassListOptionsFields";
import { ConcentrateOptionsFields } from "./components/ConcentrateOptionsFields";
import { ReportCardOptionsFields } from "./components/ReportCardOptionsFields";
import { toggle } from "./components/TermsFields";
import {
    CLASS_LIST_DATASETS,
    FormatForm,
    OUTPUTS,
    REPORT_FORMATS_PATH,
    REPORT_TYPES,
    STATUS_OPTIONS,
    checkForm,
    emptyForm,
    formatCreatePath,
    formatWhen,
    fromRead,
    toInput,
} from "./lib/formatForm";

const isObject = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === "object" && !Array.isArray(value);

// A format's options over its dataset's defaults (a format made by hand may
// lack some): one level deep (terms, rounding, page...).
const withDefaults = (options: Record<string, unknown>, defaults?: Record<string, unknown>) => {
    const merged: Record<string, unknown> = { ...(defaults ?? {}), ...options };
    Object.entries(defaults ?? {}).forEach(([key, value]) => {
        if (isObject(value) && isObject(options[key])) {
            const own = options[key] as Record<string, unknown>;
            merged[key] = Object.fromEntries(
                Object.entries({ ...value, ...own }).map(([inner, innerValue]) => [
                    inner,
                    isObject(value[inner]) && isObject(innerValue)
                        ? { ...(value[inner] as object), ...innerValue }
                        : innerValue,
                ]),
            );
        }
    });
    return merged;
};

interface ReportFormatFormPageProps {
    /** a format to edit (the school's own; a global one is only shown) */
    code?: string;
    /** a format to start from; `customize`: with its code (the school's version of a global one) */
    fromCode?: string;
    customize?: boolean;
}

export default function ReportFormatFormPage({ code, fromCode, customize }: ReportFormatFormPageProps) {
    const router = useRouter();
    const { stages, programs } = useAcademicOptions();
    const [form, setForm] = useState<FormatForm>(emptyForm());
    const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
    const [loaded, setLoaded] = useState<ReportFormatRead | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [json, setJson] = useState<string | null>(null);
    const [jsonError, setJsonError] = useState<string | null>(null);

    const isEdit = !!code;
    const readOnly = !!loaded?.is_global && isEdit;
    const dataset = datasets.find((item) => item.name === form.dataset);
    const defaults = dataset?.default_options as unknown as Record<string, unknown> | undefined;

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setLoading(true);
            setError(null);
            try {
                const [found, source] = await Promise.all([
                    listDatasets(),
                    code || fromCode ? getReportFormat(code ?? fromCode ?? "") : Promise.resolve(null),
                ]);
                if (cancelled) return;
                setDatasets(found);
                const defaultsOf = (name: string | null) =>
                    found.find((item) => item.name === name)?.default_options as unknown as
                        | Record<string, unknown>
                        | undefined;
                if (!source) {
                    const empty = emptyForm();
                    setForm({ ...empty, options: withDefaults({}, defaultsOf(empty.dataset)) });
                    return;
                }
                setLoaded(source);
                const start = fromRead(source);
                start.options = withDefaults(start.options, defaultsOf(start.dataset));
                if (code) return setForm(start);
                // a new one from it: the school's version of a global one keeps its code
                setForm(
                    customize
                        ? { ...start, is_default: source.is_default }
                        : { ...start, code: "", name: `${start.name} (copia)`, is_default: false },
                );
            } catch (err) {
                if (!cancelled) setError(getApiErrorMessage(err, "Error al cargar el formato"));
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [code, fromCode, customize]);

    const set = <K extends keyof FormatForm>(key: K, value: FormatForm[K]) =>
        setForm((previous) => ({ ...previous, [key]: value }));

    const setReportType = (value: string) => {
        const type = REPORT_TYPES.find((item) => item.value === value) ?? REPORT_TYPES[0];
        const typeDefaults = datasets.find((item) => item.name === type.dataset)?.default_options as unknown as
            | Record<string, unknown>
            | undefined;
        setForm((previous) => ({
            ...previous,
            report_type: type.value,
            dataset: type.dataset,
            template: type.template,
            options: withDefaults({}, typeDefaults),
        }));
    };

    const setScope = (key: string, values: string[]) => set("scope", { ...form.scope, [key]: values });
    const chosenStages = form.scope.academic_stage_id ?? [];
    const stagePrograms = useMemo(
        () =>
            programs.filter(
                (program) => chosenStages.length === 0 || !program.stageKey || chosenStages.includes(program.stageKey),
            ),
        [programs, chosenStages],
    );

    const applyJson = () => {
        if (json === null) return;
        try {
            const parsed = JSON.parse(json);
            if (!isObject(parsed)) throw new Error("no es un objeto");
            set("options", parsed);
            setJson(null);
            setJsonError(null);
        } catch (err) {
            setJsonError(`El JSON no es válido: ${(err as Error).message}`);
        }
    };

    const save = async () => {
        const problem = checkForm(form);
        setSaveError(problem);
        if (problem) return;
        try {
            setSaving(true);
            const input = toInput(form);
            if (isEdit && code) await updateReportFormat(code, input);
            else await createReportFormat(input);
            router.push(REPORT_FORMATS_PATH);
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar el formato"));
        } finally {
            setSaving(false);
        }
    };

    if (loading)
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando formato..." />
            </div>
        );
    if (error) return <ErrorAlert message={error} />;

    const codeLocked = isEdit || !!customize;

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                {readOnly && (
                    <div className="alert alert-info mb-2">
                        <span className="iconify lucide--globe size-5"></span>
                        <div className="flex-1">
                            Es un formato de todas las escuelas: aquí solo se consulta. Para cambiarlo en esta escuela,
                            personalízalo; tu versión lo reemplaza (con la misma clave).
                        </div>
                        <Link
                            href={formatCreatePath({ from: code, customize: true })}
                            className="btn btn-sm btn-primary">
                            Personalizar
                        </Link>
                    </div>
                )}
                {customize && !isEdit && (
                    <div className="alert alert-warning mb-2">
                        <span className="iconify lucide--pencil-ruler size-5"></span>
                        <div>
                            La versión de esta escuela del formato <strong>{fromCode}</strong>: lo reemplaza aquí. Si la
                            eliminas, se vuelve a usar el de todas las escuelas.
                        </div>
                    </div>
                )}
                {isEdit && loaded?.replaces_global && (
                    <div className="alert alert-warning mb-2">
                        <span className="iconify lucide--pencil-ruler size-5"></span>
                        <div>
                            Versión personalizada de esta escuela: reemplaza al formato de todas las escuelas con la
                            misma clave.
                        </div>
                    </div>
                )}

                <FormSection title="Formato">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <SelectField
                            label="Reporte"
                            value={form.report_type}
                            options={REPORT_TYPES}
                            onChange={setReportType}
                            placeholder="Elige"
                            disabled={readOnly || isEdit || !!fromCode}
                            hint={isEdit || fromCode ? "El reporte de un formato no cambia" : undefined}
                        />
                        <TextField
                            label="Clave"
                            value={form.code}
                            onChange={(value) => set("code", value.toUpperCase())}
                            placeholder="CONCENTRADO_SECUNDARIA"
                            disabled={readOnly || codeLocked}
                            hint={codeLocked ? "La clave no cambia" : "Letras, números, '_', '-' o '.'"}
                        />
                        <TextField
                            label="Nombre"
                            value={form.name}
                            onChange={(value) => set("name", value)}
                            hint="El título del reporte y como se ofrece al imprimir"
                            disabled={readOnly}
                        />
                        <TextField
                            label="Descripción"
                            value={form.description ?? ""}
                            onChange={(value) => set("description", value)}
                            disabled={readOnly}
                        />
                        <SelectField
                            label="Estado"
                            value={form.status}
                            options={STATUS_OPTIONS}
                            onChange={(value) => set("status", value || "ACTIVO")}
                            placeholder="Elige"
                            disabled={readOnly}
                        />
                        <FieldShell label="Salidas">
                            <div className="flex flex-wrap gap-x-4">
                                {OUTPUTS.map((output) => (
                                    <CheckboxField
                                        key={output.value}
                                        label={output.label}
                                        checked={form.output_formats.includes(output.value)}
                                        onChange={(checked) =>
                                            set(
                                                "output_formats",
                                                toggle<ReportOutput>(form.output_formats, output.value, checked),
                                            )
                                        }
                                        disabled={readOnly}
                                    />
                                ))}
                            </div>
                        </FieldShell>
                        <CheckboxField
                            label="Predeterminado"
                            checked={form.is_default}
                            onChange={(checked) => set("is_default", checked)}
                            hint="El que se propone primero en su reporte y alcance (uno por alcance: quita la marca al anterior)"
                            disabled={readOnly}
                        />
                    </div>
                </FormSection>

                <FormSection title="Dónde aplica">
                    <p className="text-base-content/60 mb-2 text-sm">
                        Sin ninguno marcado, se ofrece en todos los niveles (y programas).
                    </p>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <FieldShell label="Niveles">
                            <div className="flex flex-wrap gap-x-4">
                                {stages.map((stage) => (
                                    <CheckboxField
                                        key={stage.value}
                                        label={stage.label}
                                        checked={chosenStages.includes(stage.value)}
                                        onChange={(checked) =>
                                            setScope("academic_stage_id", toggle(chosenStages, stage.value, checked))
                                        }
                                        disabled={readOnly}
                                    />
                                ))}
                            </div>
                        </FieldShell>
                        {stagePrograms.length > 0 && (
                            <FieldShell label="Programas">
                                <div className="flex max-h-48 flex-wrap gap-x-4 overflow-y-auto">
                                    {stagePrograms.map((program) => (
                                        <CheckboxField
                                            key={program.value}
                                            label={program.label}
                                            checked={(form.scope.academic_program_id ?? []).includes(program.value)}
                                            onChange={(checked) =>
                                                setScope(
                                                    "academic_program_id",
                                                    toggle(
                                                        form.scope.academic_program_id ?? [],
                                                        program.value,
                                                        checked,
                                                    ),
                                                )
                                            }
                                            disabled={readOnly}
                                        />
                                    ))}
                                </div>
                            </FieldShell>
                        )}
                    </div>
                </FormSection>

                {form.dataset === "academic.grades" && (
                    <ActaOptionsFields
                        options={form.options as unknown as AcademicReportOptions}
                        fields={dataset?.fields ?? {}}
                        onChange={(options) => set("options", options as unknown as Record<string, unknown>)}
                        disabled={readOnly}
                    />
                )}
                {form.dataset === "academic.concentrate" && (
                    <ConcentrateOptionsFields
                        options={form.options as unknown as ConcentrateOptions}
                        onChange={(options) => set("options", options as unknown as Record<string, unknown>)}
                        disabled={readOnly}
                    />
                )}
                {form.dataset === "academic.report_card" && (
                    <ReportCardOptionsFields
                        options={form.options as unknown as ReportCardOptions}
                        onChange={(options) => set("options", options as unknown as Record<string, unknown>)}
                        disabled={readOnly}
                    />
                )}

                {CLASS_LIST_DATASETS.includes(form.dataset ?? "") && (
                    <ClassListOptionsFields
                        options={form.options as unknown as ClassListOptions}
                        onChange={(options) => set("options", options as unknown as Record<string, unknown>)}
                        disabled={readOnly}
                    />
                )}

                <FormSection title="Avanzado">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <TextField
                            label="Plantilla (reports-api)"
                            value={form.template}
                            onChange={(value) => set("template", value)}
                            hint="La ruta de la plantilla, sin extensión"
                            disabled={readOnly}
                        />
                        <TextField
                            label="Impresora"
                            value={form.printer ?? ""}
                            onChange={(value) => set("printer", value)}
                            hint="Opcional"
                            disabled={readOnly}
                        />
                    </div>
                    <details className="mt-3">
                        <summary className="cursor-pointer text-sm">Opciones en JSON</summary>
                        <p className="text-base-content/60 mt-2 text-xs">
                            Todas las opciones del formato, también las que la pantalla no muestra (agrupación, orden).
                            Al guardar, el servidor las revisa y completa.
                        </p>
                        <textarea
                            className="textarea textarea-bordered mt-2 h-64 w-full font-mono text-xs"
                            value={json ?? JSON.stringify(form.options, null, 2)}
                            onChange={(e) => setJson(e.target.value)}
                            disabled={readOnly}
                            aria-label="Opciones en JSON"
                        />
                        {jsonError && <div className="text-error text-sm">{jsonError}</div>}
                        {!readOnly && (
                            <div className="mt-2 flex gap-2">
                                <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={applyJson}
                                    disabled={json === null}>
                                    Aplicar JSON
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-ghost"
                                    onClick={() => {
                                        setJson(null);
                                        setJsonError(null);
                                    }}
                                    disabled={json === null}>
                                    Descartar cambios
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-ghost"
                                    onClick={() => {
                                        set("options", withDefaults({}, defaults));
                                        setJson(null);
                                    }}>
                                    Restablecer opciones
                                </button>
                            </div>
                        )}
                    </details>
                </FormSection>

                <ErrorAlert message={saveError} />
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                    {loaded && isEdit && (
                        <div className="text-base-content/60 mr-auto text-xs">
                            Última modificación: {formatWhen(loaded.modified)}
                            {loaded.modified_by ? ` por ${loaded.modified_by}` : ""}
                        </div>
                    )}
                    <Link href={REPORT_FORMATS_PATH} className="btn btn-ghost">
                        {readOnly ? "Regresar" : "Cancelar"}
                    </Link>
                    {!readOnly && (
                        <button className="btn btn-primary" onClick={save} disabled={saving || json !== null}>
                            {saving ? (
                                <span className="loading loading-spinner loading-sm"></span>
                            ) : isEdit ? (
                                "Actualizar"
                            ) : (
                                "Guardar"
                            )}
                        </button>
                    )}
                </div>
                {json !== null && !readOnly && (
                    <p className="text-warning text-right text-xs">
                        Aplica o descarta los cambios del JSON para guardar.
                    </p>
                )}
            </div>
        </div>
    );
}
