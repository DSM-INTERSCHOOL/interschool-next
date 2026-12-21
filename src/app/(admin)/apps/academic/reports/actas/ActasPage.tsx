"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { PageTitle } from "@/components/PageTitle";
import {
    AcademicDataset,
    AcademicReportOptions,
    DatasetQuery,
    ReportFormat,
    ReportGroup,
    ReportOutput,
    SubcourseMode,
} from "@/interfaces/IAcademicReport";
import { TermRead } from "@/interfaces/ITerm";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import {
    getDatasetInfo,
    getReportDataset,
    getReportFormats,
    listReportGroups,
    printAcademicReport,
    printErrorMessage,
} from "@/services/academicReport.service";
import { getTerms } from "@/services/term.service";

import { ErrorAlert, FieldShell, SelectField } from "../../components/FormFields";
import { FieldPicker } from "../../grades/components/FieldPicker";
import { teacherRoleLabel } from "../../lib/teachers";
import { SUBJECT_TYPE_OPTIONS, subjectTypeLabel } from "../../subjects/constants";
import { ActaPreview } from "./components/ActaPreview";
import { FreshnessBanner, isPending } from "./components/FreshnessBanner";
import {
    EMPTY_REPORT_FILTERS,
    ReportFilterBar,
    ReportFilterState,
    useReportFilterKeys,
} from "./components/ReportFilterBar";

const REPORT_TYPE = "ACTA_CALIFICACION";
const ALL_TERMS = "ALL";
const REFRESH_MS = 5000;

// "Incluir subcursos": how deep, and of which types: all, or those chosen
// (the subjects' own types and the blocks are roots)
const MAX_LEVELS = [1, 2, 3, 4];
const SUBCOURSE_TYPES = SUBJECT_TYPE_OPTIONS.filter(
    (option) => option.value !== "MATERIA" && option.value !== "BLOQUE",
);

// an acta: its subject, or a sub-course's path ("INGLÉS › SPEAKING")
const courseTitle = (group: ReportGroup) =>
    (group.header.level ? group.header.course_path : null) || group.header.subject_name || group.header.course_name;

const groupTitle = (group: ReportGroup) =>
    [courseTitle(group), group.header.group_name || group.header.group_id].filter(Boolean).join(" · ");

// what tells an acta from the rest (with sub-courses, several of a subject)
const actaKey = (group: ReportGroup) => JSON.stringify(group.key);

const teachersOf = (group: ReportGroup) =>
    (group.header.teachers ?? [])
        .map((teacher) =>
            teacher.teacher_role === "TITULAR"
                ? teacher.person_name
                : `${teacher.person_name} (${teacherRoleLabel(teacher.teacher_role).toLowerCase()})`,
        )
        .join(", ");

const OUTPUT_LABELS: Record<ReportOutput, { label: string; icon: string }> = {
    PDF: { label: "PDF", icon: "lucide--file-text" },
    XLSX: { label: "Excel", icon: "lucide--file-spreadsheet" },
    CSV: { label: "CSV", icon: "lucide--file" },
};

// Actas de calificaciones: the actas (a subject of a group each) that meet
// the filters. The report's format says what can be chosen: which terms (one,
// all or either) and which columns. Opening an acta shows the same data that
// is printed; printing (PDF, Excel, CSV) is for one acta or every listed one.
export default function ActasPage() {
    const { core, toFilters } = useReportFilterKeys();
    const [filterState, setFilterState] = useState<ReportFilterState>(EMPTY_REPORT_FILTERS);
    const [formats, setFormats] = useState<ReportFormat[]>([]);
    const [defaultOptions, setDefaultOptions] = useState<AcademicReportOptions | null>(null);
    const [formatCode, setFormatCode] = useState("");
    const [terms, setTerms] = useState<TermRead[]>([]);
    // the terms chosen (none at first: "Seleccionar")
    const [pickedTerms, setPickedTerms] = useState<string[]>([]);
    const [columns, setColumns] = useState<string[]>([]);
    const [withSubcourses, setWithSubcourses] = useState(false);
    const [subcourseMode, setSubcourseMode] = useState<SubcourseMode>("ROWS");
    const [maxLevel, setMaxLevel] = useState(1);
    // empty: every type
    const [subjectTypes, setSubjectTypes] = useState<string[]>([]);
    const [listing, setListing] = useState<AcademicDataset | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [opened, setOpened] = useState<ReportGroup | null>(null);
    const [preview, setPreview] = useState<AcademicDataset | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [printing, setPrinting] = useState<string | null>(null);
    const [printError, setPrintError] = useState<string | null>(null);

    const { yearKey, stageKey } = filterState;
    const format = formats.find((item) => item.code === formatCode) ?? null;
    const options = format?.options ?? defaultOptions;
    const selection = options?.terms.selection ?? "BOTH";
    const formatOutputs = format?.output_formats ?? (["PDF", "XLSX", "CSV"] as ReportOutput[]);
    // a row per student, the terms as columns: not with the whole tree
    const termColumns = options?.layout === "TERM_COLUMNS";
    // the whole tree: too wide for a page, only Excel
    const wholeTree = withSubcourses && subcourseMode === "TREE" && !termColumns;
    const outputs = wholeTree ? formatOutputs.filter((output) => output === "XLSX") : formatOutputs;

    // a format with the terms as columns doesn't print the whole tree
    useEffect(() => {
        if (termColumns && subcourseMode === "TREE") setSubcourseMode("ROWS");
    }, [termColumns, subcourseMode]);

    useEffect(() => {
        getDatasetInfo()
            .then((info) => setDefaultOptions(info?.default_options ?? null))
            .catch(() => setDefaultOptions(null));
    }, []);

    // the formats that apply to the stage (the default one first)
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

    // the stage's terms (of the types the format prints) that the campus
    // takes: its own, or the general ones
    const campusId = filterState.campusId;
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

    // a format change brings its columns (those shown by default)
    useEffect(() => {
        if (!options) return;
        setColumns(options.columns.filter((column) => column.default !== false).map((column) => column.field));
    }, [options]);

    // the terms offered changed: those chosen that are still offered
    useEffect(() => {
        setPickedTerms((current) => {
            const offered = current.filter((value) => termOptions.some((option) => option.value === value));
            return selection === "SINGLE" ? offered.slice(0, 1) : offered;
        });
    }, [termOptions, selection]);

    // what's asked: every term, one, or several
    const termQuery = useMemo<Pick<DatasetQuery, "term" | "terms"> | null>(() => {
        if (selection === "SINGLE") return pickedTerms[0] ? { term: pickedTerms[0] } : null;
        // (no stage yet: its terms aren't known, every one)
        if (selection === "ALL" || termOptions.length === 0) return { term: ALL_TERMS };
        if (pickedTerms.length === 0) return null;
        if (pickedTerms.length === termOptions.length) return { term: ALL_TERMS };
        return pickedTerms.length === 1 ? { term: pickedTerms[0] } : { terms: pickedTerms };
    }, [selection, pickedTerms, termOptions]);
    const severalTerms = termQuery?.term === ALL_TERMS || !!termQuery?.terms;

    const query = useMemo<DatasetQuery | null>(() => {
        // (with several campuses, one chosen first; the stage, always)
        if (!yearKey || filterState.campusId === "" || !stageKey || !termQuery || columns.length === 0) return null;
        return {
            filters: toFilters(filterState),
            format_code: formatCode || null,
            ...termQuery,
            columns,
            ...(withSubcourses
                ? subcourseMode === "TREE" && !termColumns
                    ? { subcourses: subcourseMode }
                    : {
                          subcourses: subcourseMode,
                          max_level: maxLevel,
                          subject_types: subjectTypes.length ? subjectTypes : null,
                      }
                : {}),
        };
    }, [
        filterState,
        formatCode,
        termQuery,
        columns,
        withSubcourses,
        subcourseMode,
        termColumns,
        maxLevel,
        subjectTypes,
        core.programKeys,
        core.modalityKeys,
    ]);

    const load = useCallback(
        async (quiet = false) => {
            if (!query) return;
            try {
                if (!quiet) setLoading(true);
                setListing(await listReportGroups(query));
                setError(null);
            } catch (err) {
                setError(getApiErrorMessage(err, "No se pudieron consultar las actas"));
            } finally {
                setLoading(false);
            }
        },
        [query],
    );

    const openQuery = useCallback(
        (group: ReportGroup): DatasetQuery | null =>
            query && group.header.root_course_id
                ? {
                      ...query,
                      filters: {
                          ...query.filters,
                          course_id: group.header.root_course_id,
                          // with sub-courses, only that acta
                          acta_course_id: group.header.course_id ?? group.header.root_course_id,
                      },
                  }
                : null,
        [query],
    );

    const loadPreview = useCallback(
        async (group: ReportGroup, quiet = false) => {
            const one = openQuery(group);
            if (!one) return;
            try {
                if (!quiet) setPreviewLoading(true);
                setPreview(await getReportDataset(one));
            } catch (err) {
                setError(getApiErrorMessage(err, "No se pudo abrir el acta"));
            } finally {
                setPreviewLoading(false);
            }
        },
        [openQuery],
    );

    // the query changed: what's shown is no longer it
    useEffect(() => {
        setListing(null);
        setOpened(null);
        setPreview(null);
    }, [query]);

    // while changes are on their way, read again
    const pending = isPending(preview?.freshness ?? listing?.freshness);
    useEffect(() => {
        if (!pending) return;
        const timer = setInterval(() => {
            if (opened) loadPreview(opened, true);
            else load(true);
        }, REFRESH_MS);
        return () => clearInterval(timer);
    }, [pending, opened, load, loadPreview]);

    const open = (group: ReportGroup) => {
        setOpened(group);
        setPreview(null);
        loadPreview(group);
    };

    const print = async (output: ReportOutput, group?: ReportGroup) => {
        const printed = group ? openQuery(group) : query;
        if (!printed) return;
        try {
            setPrinting(`${output}:${group ? actaKey(group) : "*"}`);
            setPrintError(null);
            await printAcademicReport(printed, output);
        } catch (err) {
            setPrintError(await printErrorMessage(err));
        } finally {
            setPrinting(null);
        }
    };

    const PrintButtons = ({ group }: { group?: ReportGroup }) => (
        <div className="flex flex-wrap gap-1">
            {outputs.length === 0 && (
                <span className="text-base-content/60 text-xs">Este formato no se imprime en Excel.</span>
            )}
            {outputs.map((output) => {
                const busy = printing === `${output}:${group ? actaKey(group) : "*"}`;
                return (
                    <button
                        key={output}
                        type="button"
                        className={`btn btn-sm ${group ? "btn-ghost" : "btn-outline"}`}
                        disabled={!!printing}
                        title={group ? `Imprimir esta acta en ${OUTPUT_LABELS[output].label}` : undefined}
                        onClick={() => print(output, group)}>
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

    const groups = listing?.groups ?? [];
    const termHint =
        selection === "ALL"
            ? "Este formato imprime todos los periodos."
            : !stageKey
              ? "Elige el nivel para escoger un periodo."
              : selection === "SINGLE"
                ? "Este formato se imprime por periodo."
                : undefined;

    return (
        <>
            <PageTitle title="Actas de calificaciones" />
            <div className="mt-5 space-y-4">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body gap-4">
                        <ErrorAlert message={core.error} />
                        <ReportFilterBar value={filterState} onChange={setFilterState} core={core} stageRequired />
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                            <SelectField
                                label="Formato"
                                value={formatCode}
                                options={formats.map((item) => ({
                                    value: item.code,
                                    label: item.is_default ? `${item.name} (predeterminado)` : item.name,
                                }))}
                                onChange={setFormatCode}
                                placeholder="Acta genérica"
                                hint={
                                    formats.length === 0
                                        ? "Sin formatos configurados: se usa el acta genérica."
                                        : undefined
                                }
                            />
                            {selection === "SINGLE" ? (
                                <SelectField
                                    label="Periodo"
                                    value={pickedTerms[0] ?? ""}
                                    options={termOptions}
                                    onChange={(value) => setPickedTerms(value ? [value] : [])}
                                    placeholder="Selecciona"
                                    hint={termHint}
                                />
                            ) : selection === "ALL" || termOptions.length === 0 ? (
                                <SelectField
                                    label="Periodos"
                                    value={ALL_TERMS}
                                    options={[{ value: ALL_TERMS, label: "Todos los periodos" }]}
                                    onChange={() => undefined}
                                    disabled
                                    hint={termHint}
                                />
                            ) : (
                                <FieldShell label="Periodos" hint={termHint}>
                                    {/* the same multi-select as the columns */}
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
                            <FieldShell label="Columnas" className="md:col-span-2">
                                {/* the same multi-select as the capture; by default, the format's
                                    (grade and absences) */}
                                <FieldPicker
                                    selected={columns}
                                    onChange={setColumns}
                                    options={(options?.columns ?? []).map((column) => ({
                                        key: column.field,
                                        label: column.label,
                                    }))}
                                    defaults={(options?.columns ?? [])
                                        .filter((column) => column.default !== false)
                                        .map((column) => column.field)}
                                    align="start"
                                    block
                                    buttonClassName="btn-outline border-base-300"
                                />
                            </FieldShell>
                        </div>
                        <div className="border-base-300 rounded-box space-y-3 border p-3">
                            <label className="label w-fit cursor-pointer gap-2">
                                <input
                                    type="checkbox"
                                    className="toggle toggle-sm toggle-primary"
                                    checked={withSubcourses}
                                    onChange={(event) => setWithSubcourses(event.target.checked)}
                                />
                                <span className="label-text font-medium">Incluir subcursos</span>
                            </label>
                            {withSubcourses && (
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                                    <div className="md:col-span-2">
                                        <div className="label">
                                            <span className="label-text">Cómo</span>
                                        </div>
                                        <div className="space-y-1">
                                            <label className="label cursor-pointer justify-start gap-2 text-sm">
                                                <input
                                                    type="radio"
                                                    className="radio radio-sm"
                                                    checked={subcourseMode === "ROWS"}
                                                    onChange={() => setSubcourseMode("ROWS")}
                                                />
                                                En el formato actual: un acta por cada subcurso
                                            </label>
                                            <label className="label cursor-pointer justify-start gap-2 text-sm">
                                                <input
                                                    type="radio"
                                                    className="radio radio-sm"
                                                    checked={subcourseMode === "COLUMNS"}
                                                    onChange={() => setSubcourseMode("COLUMNS")}
                                                />
                                                Como columnas (horizontal): cada curso con sus subcursos inmediatos
                                            </label>
                                            <label
                                                className={`label justify-start gap-2 text-sm ${termColumns ? "opacity-50" : "cursor-pointer"}`}
                                                title={
                                                    termColumns
                                                        ? "El árbol completo no se imprime con los periodos en columnas"
                                                        : undefined
                                                }>
                                                <input
                                                    type="radio"
                                                    className="radio radio-sm"
                                                    checked={subcourseMode === "TREE" && !termColumns}
                                                    onChange={() => setSubcourseMode("TREE")}
                                                    disabled={termColumns}
                                                />
                                                Árbol completo (sólo Excel): cada curso raíz con todos sus subcursos
                                                como columnas
                                                {termColumns && " — no disponible con los periodos en columnas"}
                                            </label>
                                        </div>
                                        {subcourseMode === "COLUMNS" && termColumns && (
                                            <span className="text-base-content/60 text-xs">
                                                Cada periodo lleva sus subcursos y la calificación del curso; si no
                                                caben en la hoja, el acta se parte en hojas por periodos.
                                            </span>
                                        )}
                                        {subcourseMode === "TREE" && !termColumns && (
                                            <span className="text-base-content/60 text-xs">
                                                Incluye todos los niveles y tipos, como está el árbol; los periodos van
                                                como renglones de cada alumno. Es un reporte extenso.
                                            </span>
                                        )}
                                        {subcourseMode === "COLUMNS" && severalTerms && !termColumns && (
                                            <span className="text-base-content/60 text-xs">
                                                Se recomienda un periodo por acta; con varios, los periodos van como
                                                renglones de cada alumno.
                                            </span>
                                        )}
                                    </div>
                                    {subcourseMode !== "TREE" && (
                                        <SelectField
                                            label="Profundidad"
                                            value={String(maxLevel)}
                                            options={MAX_LEVELS.map((level) => ({
                                                value: String(level),
                                                label: level === 1 ? "1 nivel (sus subcursos)" : `${level} niveles`,
                                            }))}
                                            onChange={(value) => setMaxLevel(Number(value) || 1)}
                                        />
                                    )}
                                    {subcourseMode !== "TREE" && (
                                        <div>
                                            <div className="label">
                                                <span className="label-text">Tipos</span>
                                            </div>
                                            <div className="grid w-fit grid-cols-[repeat(2,9rem)] gap-x-3 gap-y-1">
                                                <label className="label cursor-pointer justify-start gap-1 text-xs font-medium">
                                                    <input
                                                        type="checkbox"
                                                        className="checkbox checkbox-xs"
                                                        checked={subjectTypes.length === 0}
                                                        onChange={() => setSubjectTypes([])}
                                                    />
                                                    Todos
                                                </label>
                                                {SUBCOURSE_TYPES.map((type) => (
                                                    <label
                                                        key={type.value}
                                                        className="label cursor-pointer justify-start gap-1 text-xs">
                                                        <input
                                                            type="checkbox"
                                                            className="checkbox checkbox-xs"
                                                            checked={subjectTypes.includes(type.value)}
                                                            onChange={() =>
                                                                setSubjectTypes((prev) =>
                                                                    prev.includes(type.value)
                                                                        ? prev.filter((value) => value !== type.value)
                                                                        : [...prev, type.value],
                                                                )
                                                            }
                                                        />
                                                        {type.label}
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="mt-2 flex justify-end">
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
                            {groups.length > 0 && (
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-base-content/70 text-sm">
                                        {groups.length} {groups.length === 1 ? "acta" : "actas"}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-base-content/70 text-sm">Imprimir todas:</span>
                                        <PrintButtons />
                                    </div>
                                </div>
                            )}
                            <ErrorAlert message={printError} />
                            <div className="border-base-300 rounded-box overflow-x-auto border">
                                <table className="table-sm table">
                                    <thead className="bg-base-200">
                                        <tr>
                                            <th>Materia</th>
                                            <th>Grupo</th>
                                            <th>Profesores</th>
                                            <th className="text-right">Alumnos</th>
                                            <th>Periodos</th>
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {groups.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="text-base-content/60 py-4 text-center">
                                                    No hay actas con estos filtros.
                                                </td>
                                            </tr>
                                        ) : (
                                            groups.map((group) => (
                                                <tr key={actaKey(group)}>
                                                    <td
                                                        style={
                                                            group.header.level
                                                                ? {
                                                                      paddingLeft: `${0.75 + group.header.level * 1.25}rem`,
                                                                  }
                                                                : undefined
                                                        }>
                                                        <button
                                                            type="button"
                                                            className="link link-hover text-left"
                                                            onClick={() => open(group)}>
                                                            {group.header.level
                                                                ? group.header.course_label
                                                                : group.header.subject_name || group.header.course_name}
                                                        </button>
                                                        {!!group.header.level && (
                                                            <span
                                                                className="badge badge-ghost badge-xs ml-2"
                                                                title={group.header.course_path ?? undefined}>
                                                                {group.header.subject_type
                                                                    ? subjectTypeLabel(group.header.subject_type)
                                                                    : "subcurso"}
                                                            </span>
                                                        )}
                                                        {!!group.header.subcourses?.length && (
                                                            <span
                                                                className="badge badge-outline badge-xs ml-2"
                                                                title={group.header.subcourses
                                                                    .map((child) => child.label)
                                                                    .join(", ")}>
                                                                {group.header.subcourses.length}{" "}
                                                                {listing?.shape === "TREE" ? "subcursos" : "columnas"}
                                                            </span>
                                                        )}
                                                        {group.header.divisible && (
                                                            <span
                                                                className="badge badge-info badge-xs ml-2"
                                                                title="Cada alumno la cursa por su especialidad o taller">
                                                                divisible
                                                            </span>
                                                        )}
                                                        {group.header.is_block && (
                                                            <span
                                                                className="badge badge-secondary badge-xs ml-2"
                                                                title="Alumnos de varios grupos que cursan esta especialidad">
                                                                bloque
                                                            </span>
                                                        )}
                                                        <div className="text-base-content/60 text-xs">
                                                            {[
                                                                group.header.academic_program_name,
                                                                group.header.program_year_name,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(" · ")}
                                                        </div>
                                                    </td>
                                                    <td>{group.header.group_name || group.header.group_id}</td>
                                                    <td className="text-sm">{teachersOf(group)}</td>
                                                    <td className="text-right">{group.students}</td>
                                                    <td className="text-xs">
                                                        {group.terms.map((item) => (
                                                            <span
                                                                key={item.term_id}
                                                                className={`badge badge-sm mr-1 ${
                                                                    item.status === "CERRADO"
                                                                        ? "badge-ghost"
                                                                        : "badge-warning"
                                                                }`}
                                                                title={
                                                                    item.status === "CERRADO"
                                                                        ? "Cerrado"
                                                                        : "Provisional"
                                                                }>
                                                                {item.description || item.term_id}
                                                            </span>
                                                        ))}
                                                    </td>
                                                    <td>
                                                        <PrintButtons group={group} />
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
                                        Actas
                                    </button>
                                    <h3 className="text-lg font-medium">{groupTitle(opened)}</h3>
                                    <p className="text-base-content/70 text-sm">{teachersOf(opened)}</p>
                                </div>
                                <PrintButtons group={opened} />
                            </div>
                            <ErrorAlert message={printError} />
                            {previewLoading && !preview ? (
                                <div className="py-8 text-center">
                                    <span className="loading loading-spinner"></span>
                                </div>
                            ) : (
                                preview && <ActaPreview dataset={preview} />
                            )}
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
