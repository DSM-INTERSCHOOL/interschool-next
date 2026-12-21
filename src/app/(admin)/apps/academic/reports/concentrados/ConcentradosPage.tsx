"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { PageTitle } from "@/components/PageTitle";
import {
    Classifier,
    ConcentrateDataset,
    ConcentrateOptions,
    ConcentratePage,
    DatasetQuery,
    ReportFormat,
    ReportOutput,
} from "@/interfaces/IAcademicReport";
import { TermRead } from "@/interfaces/ITerm";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import {
    CONCENTRATE_DATASET,
    getConcentrateDataset,
    getDatasetInfo,
    getReportFormats,
    printAcademicReport,
    printErrorMessage,
} from "@/services/academicReport.service";
import { getTerms } from "@/services/term.service";

import { ErrorAlert, FieldShell, SelectField } from "../../components/FormFields";
import { FieldPicker } from "../../grades/components/FieldPicker";
import { FreshnessBanner, isPending } from "../actas/components/FreshnessBanner";
import {
    EMPTY_REPORT_FILTERS,
    ReportFilterBar,
    ReportFilterState,
    useReportFilterKeys,
} from "../actas/components/ReportFilterBar";
import { ConcentratePreview } from "./components/ConcentratePreview";

const REPORT_TYPE = "CONCENTRADO";
const ALL_TERMS = "ALL";
const REFRESH_MS = 5000;

const CLASSIFIER_LABELS: Record<Classifier, string> = { ACADEMY: "Academia", CATEGORY: "Categoría" };
const ROUNDING_LABELS: Record<string, string> = {
    HALF_UP: "redondeo hacia arriba",
    HALF_DOWN: "redondeo hacia abajo",
    TRUNCATE: "truncado",
};

const OUTPUT_LABELS: Record<ReportOutput, { label: string; icon: string }> = {
    PDF: { label: "PDF", icon: "lucide--file-text" },
    XLSX: { label: "Excel", icon: "lucide--file-spreadsheet" },
    CSV: { label: "CSV", icon: "lucide--file" },
};

const pageKey = (page: ConcentratePage) => JSON.stringify(page.key);
const pageTitle = (page: ConcentratePage) =>
    page.header.is_block
        ? `Taller ${page.header.block_name || page.header.block_id} · ${page.header.group_name || page.header.group_id}`
        : [
              page.header.group_name || page.header.group_id,
              page.header.program_year_name,
              page.header.academic_program_name,
          ]
              .filter(Boolean)
              .join(" · ");

// Concentrados de calificaciones: a page per group with the grades of every
// subject in columns and a row per student and term, the subjects grouped by
// academy and/or category (as chosen, among what the format offers) with an
// average after each group and the general one, rounded as the format says.
// Opening a group shows what is printed; printing (PDF, Excel, CSV) is for
// one group or every listed one.
export default function ConcentradosPage() {
    const { core, toFilters } = useReportFilterKeys();
    const [filterState, setFilterState] = useState<ReportFilterState>(EMPTY_REPORT_FILTERS);
    const [formats, setFormats] = useState<ReportFormat[]>([]);
    const [defaultOptions, setDefaultOptions] = useState<ConcentrateOptions | null>(null);
    const [formatCode, setFormatCode] = useState("");
    const [terms, setTerms] = useState<TermRead[]>([]);
    const [pickedTerms, setPickedTerms] = useState<string[]>([]);
    const [classifiers, setClassifiers] = useState<Classifier[]>([]);
    const [fields, setFields] = useState<string[]>([]);
    // the subjects' whole trees (sub-courses): printed only in Excel
    const [tree, setTree] = useState(false);
    const [listing, setListing] = useState<ConcentrateDataset | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [opened, setOpened] = useState<ConcentratePage | null>(null);
    const [preview, setPreview] = useState<ConcentrateDataset | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [printing, setPrinting] = useState<string | null>(null);
    const [printError, setPrintError] = useState<string | null>(null);

    const { yearKey, stageKey, campusId } = filterState;
    const format = formats.find((item) => item.code === formatCode) ?? null;
    const options = (format?.options as unknown as ConcentrateOptions | undefined) ?? defaultOptions;
    const selection = options?.terms.selection ?? "BOTH";
    const treeAllowed = options?.tree_allowed !== false;
    const withTree = tree && treeAllowed;
    const formatOutputs = format?.output_formats ?? (["PDF", "XLSX", "CSV"] as ReportOutput[]);
    const outputs = withTree ? formatOutputs.filter((output) => output === "XLSX") : formatOutputs;
    const offered = options?.classifiers ?? [];
    const offeredFields = options?.columns ?? [];

    useEffect(() => {
        getDatasetInfo(CONCENTRATE_DATASET)
            .then((info) => setDefaultOptions((info?.default_options as unknown as ConcentrateOptions) ?? null))
            .catch(() => setDefaultOptions(null));
    }, []);

    useEffect(() => {
        getReportFormats(REPORT_TYPE, { academic_stage_id: stageKey })
            .then((found) => {
                setFormats(found);
                setFormatCode((current) =>
                    found.some((item) => item.code === current) ? current : (found[0]?.code ?? ""),
                );
            })
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar los formatos")));
    }, [stageKey]);

    // a format brings its grouping by default
    useEffect(() => {
        if (!options) return;
        setClassifiers(options.classifiers_default ?? []);
        setFields(
            (options.columns ?? [])
                .filter((column) => column.field === "mark" || column.default !== false)
                .map((column) => column.field),
        );
    }, [options]);

    useEffect(() => {
        setTerms([]);
        if (!yearKey || !stageKey) return;
        getTerms({
            schoolId: getOrgConfig().schoolId,
            academicYearId: yearKey,
            academicStageId: stageKey,
            campusId: campusId || undefined,
        })
            .then(setTerms)
            .catch(() => setTerms([]));
    }, [yearKey, stageKey, campusId]);

    const termOptions = useMemo(() => {
        const types = options?.terms.types;
        return terms
            .filter((item) => !types || types.includes(item.type ?? ""))
            .sort((a, b) => a.term_id.localeCompare(b.term_id, "es", { numeric: true }))
            .map((item) => ({
                value: item.term_id,
                label: item.description ? `${item.term_id} · ${item.description}` : item.term_id,
            }));
    }, [terms, options]);

    useEffect(() => {
        setPickedTerms((current) => {
            const still = current.filter((value) => termOptions.some((option) => option.value === value));
            return selection === "SINGLE" ? still.slice(0, 1) : still;
        });
    }, [termOptions, selection]);

    const termQuery = useMemo<Pick<DatasetQuery, "term" | "terms"> | null>(() => {
        if (selection === "SINGLE") return pickedTerms[0] ? { term: pickedTerms[0] } : null;
        if (selection === "ALL" || termOptions.length === 0) return { term: ALL_TERMS };
        if (pickedTerms.length === 0) return null;
        if (pickedTerms.length === termOptions.length) return { term: ALL_TERMS };
        return pickedTerms.length === 1 ? { term: pickedTerms[0] } : { terms: pickedTerms };
    }, [selection, pickedTerms, termOptions]);

    const query = useMemo<DatasetQuery | null>(() => {
        if (!yearKey || filterState.campusId === "" || !termQuery) return null;
        return {
            filters: toFilters(filterState),
            format_code: formatCode || null,
            ...termQuery,
            // (in the format's order)
            classifiers: offered.filter((level) => classifiers.includes(level)),
            // the fields each subject shows (the grade always)
            ...(offeredFields.length > 1 ? { columns: fields } : {}),
            ...(withTree ? { subcourses: "TREE" as const } : {}),
        };
    }, [
        withTree,
        filterState,
        formatCode,
        termQuery,
        classifiers,
        offered.join(),
        fields.join(),
        offeredFields.length,
        core.programKeys,
        core.modalityKeys,
    ]);

    const load = useCallback(
        async (quiet = false) => {
            if (!query) return;
            try {
                if (!quiet) setLoading(true);
                setListing(await getConcentrateDataset(query, false));
                setError(null);
            } catch (err) {
                setError(getApiErrorMessage(err, "No se pudo consultar el concentrado"));
            } finally {
                setLoading(false);
            }
        },
        [query],
    );

    // one page: its group's (and the rest of its keys)
    const pageQuery = useCallback(
        (page: ConcentratePage): DatasetQuery | null =>
            query
                ? {
                      ...query,
                      filters: {
                          ...query.filters,
                          ...(page.key.group ? { group_id: page.key.group } : {}),
                          ...(page.key.program_year ? { program_year_id: page.key.program_year } : {}),
                          ...(page.key.stage ? { academic_stage_id: page.key.stage } : {}),
                          // a block's sheet: only its block
                          ...(page.key.block ? { course_id: page.key.block } : {}),
                      },
                  }
                : null,
        [query],
    );

    const loadPreview = useCallback(
        async (page: ConcentratePage, quiet = false) => {
            const one = pageQuery(page);
            if (!one) return;
            try {
                if (!quiet) setPreviewLoading(true);
                setPreview(await getConcentrateDataset(one));
            } catch (err) {
                setError(getApiErrorMessage(err, "No se pudo abrir el concentrado"));
            } finally {
                setPreviewLoading(false);
            }
        },
        [pageQuery],
    );

    useEffect(() => {
        setListing(null);
        setOpened(null);
        setPreview(null);
    }, [query]);

    const pending = isPending(preview?.freshness ?? listing?.freshness);
    useEffect(() => {
        if (!pending) return;
        const timer = setInterval(() => {
            if (opened) loadPreview(opened, true);
            else load(true);
        }, REFRESH_MS);
        return () => clearInterval(timer);
    }, [pending, opened, load, loadPreview]);

    const open = (page: ConcentratePage) => {
        setOpened(page);
        setPreview(null);
        loadPreview(page);
    };

    const print = async (output: ReportOutput, page?: ConcentratePage) => {
        const printed = page ? pageQuery(page) : query;
        if (!printed) return;
        try {
            setPrinting(`${output}:${page ? pageKey(page) : "*"}`);
            setPrintError(null);
            await printAcademicReport(printed, output, CONCENTRATE_DATASET);
        } catch (err) {
            setPrintError(await printErrorMessage(err));
        } finally {
            setPrinting(null);
        }
    };

    const PrintButtons = ({ page }: { page?: ConcentratePage }) => (
        <div className="flex flex-wrap gap-1">
            {outputs.map((output) => {
                const busy = printing === `${output}:${page ? pageKey(page) : "*"}`;
                return (
                    <button
                        key={output}
                        type="button"
                        className={`btn btn-sm ${page ? "btn-ghost" : "btn-outline"}`}
                        disabled={!!printing}
                        onClick={() => print(output, page)}>
                        {busy ? (
                            <span className="loading loading-spinner loading-xs"></span>
                        ) : (
                            <span className={`iconify ${OUTPUT_LABELS[output].icon} size-4`}></span>
                        )}
                        {OUTPUT_LABELS[output].label}
                    </button>
                );
            })}
        </div>
    );

    const toggleClassifier = (level: Classifier) =>
        setClassifiers((current) =>
            current.includes(level) ? current.filter((item) => item !== level) : [...current, level],
        );

    const toggleField = (field: string) =>
        setFields((current) =>
            current.includes(field) ? current.filter((item) => item !== field) : [...current, field],
        );

    // how the format averages, to say it on screen
    const roundingText = (level: Classifier | "GENERAL") => {
        const rule = options?.rounding?.[level];
        return rule ? `${ROUNDING_LABELS[rule.operation] ?? rule.operation} a ${rule.decimals} decimal(es)` : "";
    };

    const pages = listing?.groups ?? [];
    const previewPage = preview?.groups[0] ?? null;

    return (
        <>
            <PageTitle title="Concentrados de calificaciones" />
            <div className="mt-5 space-y-4">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body gap-4">
                        <ErrorAlert message={core.error} />
                        <ReportFilterBar
                            value={filterState}
                            onChange={setFilterState}
                            core={core}
                            withTeacher={false}
                        />
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                            <SelectField
                                label="Formato"
                                value={formatCode}
                                options={formats.map((item) => ({
                                    value: item.code,
                                    label: item.is_default ? `${item.name} (predeterminado)` : item.name,
                                }))}
                                onChange={setFormatCode}
                                placeholder="Concentrado general"
                            />
                            {selection === "SINGLE" ? (
                                <SelectField
                                    label="Periodo"
                                    value={pickedTerms[0] ?? ""}
                                    options={termOptions}
                                    onChange={(value) => setPickedTerms(value ? [value] : [])}
                                    placeholder="Selecciona"
                                    hint={!stageKey ? "Elige el nivel para escoger un periodo." : undefined}
                                />
                            ) : selection === "ALL" || termOptions.length === 0 ? (
                                <SelectField
                                    label="Periodos"
                                    value={ALL_TERMS}
                                    options={[{ value: ALL_TERMS, label: "Todos los periodos" }]}
                                    onChange={() => undefined}
                                    disabled
                                    hint={!stageKey ? "Elige el nivel para escoger periodos." : undefined}
                                />
                            ) : (
                                <FieldShell label="Periodos">
                                    <FieldPicker
                                        selected={pickedTerms}
                                        onChange={setPickedTerms}
                                        options={termOptions.map((option) => ({
                                            key: option.value,
                                            label: option.label,
                                        }))}
                                        defaults={[]}
                                        align="start"
                                        allLabel="Todos los periodos"
                                        icon="lucide--calendar"
                                        placeholder="Seleccionar"
                                        block
                                        buttonClassName="btn-outline border-base-300"
                                    />
                                </FieldShell>
                            )}
                            {offered.length > 0 && (
                                <FieldShell
                                    label="Agrupar materias por"
                                    className="md:col-span-2"
                                    hint={
                                        options?.classifiers_fixed
                                            ? "Este formato fija la agrupación."
                                            : "Cada grupo lleva su promedio; sin agrupar, sólo el promedio general."
                                    }>
                                    <div className="flex flex-wrap gap-4 pt-2">
                                        {offered.map((level) => (
                                            <label key={level} className="label cursor-pointer gap-2 text-sm">
                                                <input
                                                    type="checkbox"
                                                    className="checkbox checkbox-sm"
                                                    checked={classifiers.includes(level)}
                                                    disabled={options?.classifiers_fixed}
                                                    onChange={() => toggleClassifier(level)}
                                                />
                                                {CLASSIFIER_LABELS[level]}
                                                <span className="text-base-content/60 text-xs">
                                                    (promedio: {roundingText(level)})
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                </FieldShell>
                            )}
                            {treeAllowed && (
                                <FieldShell
                                    label="Subcursos"
                                    className="md:col-span-2"
                                    hint="Cada materia con todo su árbol (habilidades, registros...) antes de su calificación; una hoja por grupo (con el grupo de un bloque, una por taller). Sólo en Excel.">
                                    <label className="label cursor-pointer justify-start gap-2 pt-2 text-sm">
                                        <input
                                            type="checkbox"
                                            className="checkbox checkbox-sm"
                                            checked={tree}
                                            onChange={(e) => setTree(e.target.checked)}
                                        />
                                        Desplegar subcursos (sólo Excel)
                                    </label>
                                </FieldShell>
                            )}
                            {offeredFields.length > 1 && (
                                <FieldShell
                                    label="Columnas por materia"
                                    className="md:col-span-2"
                                    hint="Los promedios, reprobadas y lugar son de la calificación; las faltas se suman (total por alumno y del grupo).">
                                    <div className="flex flex-wrap gap-4 pt-2">
                                        {offeredFields.map((column) => (
                                            <label key={column.field} className="label cursor-pointer gap-2 text-sm">
                                                <input
                                                    type="checkbox"
                                                    className="checkbox checkbox-sm"
                                                    checked={column.field === "mark" || fields.includes(column.field)}
                                                    disabled={column.field === "mark"}
                                                    onChange={() => toggleField(column.field)}
                                                />
                                                {column.label}
                                            </label>
                                        ))}
                                    </div>
                                </FieldShell>
                            )}
                        </div>
                        {options && (
                            <p className="text-base-content/60 text-xs">
                                Promedio general:{" "}
                                {options.average_basis === "GROUPS"
                                    ? "promedio de los grupos (el primer nivel elegido)"
                                    : "promedio de todas las materias"}
                                , {roundingText("GENERAL")}. Las calificaciones cuentan como en el registro de
                                calificaciones (letras por su valor, marcas especiales según su efecto); la reprobación,
                                la del registro.
                            </p>
                        )}
                        <div className="flex justify-end">
                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={!query || loading}
                                onClick={() => load()}>
                                {loading ? (
                                    <span className="loading loading-spinner loading-sm"></span>
                                ) : (
                                    <span className="iconify lucide--search size-4"></span>
                                )}
                                Consultar
                            </button>
                        </div>
                        <ErrorAlert message={error} />
                    </div>
                </div>

                {listing && <FreshnessBanner freshness={(preview ?? listing).freshness} />}

                {listing && !opened && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            {pages.length > 0 && (
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-base-content/70 text-sm">
                                        {pages.length} {pages.length === 1 ? "grupo" : "grupos"}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-base-content/70 text-sm">Imprimir todos:</span>
                                        <PrintButtons />
                                    </div>
                                </div>
                            )}
                            <ErrorAlert message={printError} />
                            <div className="border-base-300 rounded-box overflow-x-auto border">
                                <table className="table-sm table">
                                    <thead className="bg-base-200">
                                        <tr>
                                            <th>Grupo</th>
                                            <th>Nivel</th>
                                            <th className="text-right">Alumnos</th>
                                            <th className="text-right">Materias</th>
                                            <th>Periodos</th>
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pages.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="text-base-content/60 py-4 text-center">
                                                    No hay calificaciones con estos filtros.
                                                </td>
                                            </tr>
                                        ) : (
                                            pages.map((page) => (
                                                <tr key={pageKey(page)}>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="link link-hover text-left"
                                                            onClick={() => open(page)}>
                                                            {pageTitle(page)}
                                                        </button>
                                                    </td>
                                                    <td>{page.header.academic_stage_name}</td>
                                                    <td className="text-right">{page.students}</td>
                                                    <td className="text-right">
                                                        {
                                                            page.columns.filter(
                                                                (column) =>
                                                                    column.kind === "SUBJECT" &&
                                                                    (column.field ?? "mark") === "mark",
                                                            ).length
                                                        }
                                                    </td>
                                                    <td className="text-xs">
                                                        {page.terms.map((term) => (
                                                            <span
                                                                key={term.term_id}
                                                                className={`badge badge-sm mr-1 ${term.status === "CERRADO" ? "badge-ghost" : "badge-warning"}`}
                                                                title={
                                                                    term.status === "CERRADO"
                                                                        ? "Cerrado"
                                                                        : "Provisional"
                                                                }>
                                                                {term.description || term.term_id}
                                                            </span>
                                                        ))}
                                                    </td>
                                                    <td>
                                                        <PrintButtons page={page} />
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {opened && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <button
                                        type="button"
                                        className="btn btn-ghost btn-sm mb-1 px-1"
                                        onClick={() => {
                                            setOpened(null);
                                            setPreview(null);
                                        }}>
                                        <span className="iconify lucide--arrow-left size-4"></span>
                                        Grupos
                                    </button>
                                    <h3 className="text-lg font-medium">{pageTitle(opened)}</h3>
                                    <div className="text-base-content/70 flex flex-wrap gap-3 text-xs">
                                        <span className="flex items-center gap-1">
                                            <span className="bg-warning/30 inline-block size-3 rounded-sm"></span>
                                            Periodo calculado
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <span className="bg-success/30 inline-block size-3 rounded-sm"></span>
                                            Periodo final
                                        </span>
                                        <span className="text-error">En rojo: reprobada</span>
                                    </div>
                                </div>
                                <PrintButtons page={opened} />
                            </div>
                            <ErrorAlert message={printError} />
                            {previewLoading && !preview ? (
                                <div className="py-8 text-center">
                                    <span className="loading loading-spinner"></span>
                                </div>
                            ) : previewPage ? (
                                <ConcentratePreview
                                    page={previewPage}
                                    levels={
                                        previewPage.header_levels ??
                                        preview?.header_levels ??
                                        preview?.classifiers.length ??
                                        0
                                    }
                                    ranked={!!preview?.rank}
                                />
                            ) : (
                                preview && <p className="text-base-content/60 py-4 text-center">Sin datos.</p>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
