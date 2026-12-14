"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { PageTitle } from "@/components/PageTitle";
import {
    ClassListDataset,
    ClassListGroup,
    ClassListOptions,
    DatasetQuery,
    ReportFormat,
    ReportOutput,
} from "@/interfaces/IAcademicReport";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    GROUP_LIST_DATASET,
    SUBJECT_LIST_DATASET,
    getClassListDataset,
    getDatasetInfo,
    getReportFormats,
    printAcademicReport,
    printErrorMessage,
} from "@/services/academicReport.service";

import { CheckboxField, ErrorAlert, SelectField, TextField } from "../../components/FormFields";
import { teacherRoleLabel } from "../../lib/teachers";
import {
    EMPTY_REPORT_FILTERS,
    ReportFilterBar,
    ReportFilterState,
    useReportFilterKeys,
} from "../actas/components/ReportFilterBar";

export type ClassListKind = "GROUP" | "SUBJECT";

const KINDS: Record<
    ClassListKind,
    { title: string; reportType: string; dataset: string; one: string; many: string; empty: string }
> = {
    GROUP: {
        title: "Listas por grupo",
        reportType: "INSCRIPCION_GRUPO",
        dataset: GROUP_LIST_DATASET,
        one: "lista",
        many: "listas",
        empty: "No hay grupos con alumnos inscritos con estos filtros.",
    },
    SUBJECT: {
        title: "Listas por materia",
        reportType: "INSCRIPCION_MATERIA",
        dataset: SUBJECT_LIST_DATASET,
        one: "lista",
        many: "listas",
        empty: "No hay materias con alumnos inscritos con estos filtros.",
    },
};

const MAX_GRID = 40;
const DEFAULT_GRID = 10;
// the preview shows at most these grid columns (the print, all)
const PREVIEW_GRID = 20;

const OUTPUT_LABELS: Record<ReportOutput, { label: string; icon: string }> = {
    PDF: { label: "PDF", icon: "lucide--file-text" },
    XLSX: { label: "Excel", icon: "lucide--file-spreadsheet" },
    CSV: { label: "CSV", icon: "lucide--file" },
};

const listKey = (group: ClassListGroup) => JSON.stringify(group.key);

const subjectOf = (group: ClassListGroup) => group.header.subject_name || group.header.course_name || "";

const groupOf = (group: ClassListGroup) => group.header.group_name || group.header.group_id || "";

const teachersOf = (group: ClassListGroup) =>
    (group.header.teachers ?? [])
        .map((teacher) =>
            teacher.teacher_role === "TITULAR"
                ? teacher.person_name
                : `${teacher.person_name} (${teacherRoleLabel(teacher.teacher_role).toLowerCase()})`,
        )
        .join(", ");

const day = (value?: string | null) => (value ? value.slice(0, 10).split("-").reverse().join("/") : "");

// Class lists (inscripción a grupo, inscripción a materia): the students of
// each group, or of each subject of a group, as the actas list them but
// without grades, with an empty grid of the columns chosen. A group's lists
// may include its withdrawn students (bajas); a subject's never has them
// (they're no longer enrolled in it).
export default function ClassListsPage({ kind }: { kind: ClassListKind }) {
    const config = KINDS[kind];
    const subjects = kind === "SUBJECT";
    const { core, toFilters } = useReportFilterKeys();
    const [filterState, setFilterState] = useState<ReportFilterState>(EMPTY_REPORT_FILTERS);
    const [formats, setFormats] = useState<ReportFormat[]>([]);
    const [defaultOptions, setDefaultOptions] = useState<ClassListOptions | null>(null);
    const [formatCode, setFormatCode] = useState("");
    const [grid, setGrid] = useState(String(DEFAULT_GRID));
    const [withWithdrawn, setWithWithdrawn] = useState(false);
    const [listing, setListing] = useState<ClassListDataset | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [opened, setOpened] = useState<ClassListGroup | null>(null);
    const [preview, setPreview] = useState<ClassListGroup | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [printing, setPrinting] = useState<string | null>(null);
    const [printError, setPrintError] = useState<string | null>(null);

    const { yearKey, stageKey } = filterState;
    const format = formats.find((item) => item.code === formatCode) ?? null;
    const options = (format?.options as unknown as ClassListOptions | undefined) ?? defaultOptions;
    const outputs = format?.output_formats ?? (["PDF", "XLSX", "CSV"] as ReportOutput[]);
    const gridNumber = Number(grid);
    const gridValid = grid.trim() !== "" && Number.isInteger(gridNumber) && gridNumber >= 0 && gridNumber <= MAX_GRID;

    useEffect(() => {
        getDatasetInfo(config.dataset)
            .then((info) => setDefaultOptions((info?.default_options as unknown as ClassListOptions) ?? null))
            .catch(() => setDefaultOptions(null));
    }, [config.dataset]);

    // the formats that apply to the stage (the default one first)
    useEffect(() => {
        getReportFormats(config.reportType, { academic_stage_id: stageKey })
            .then((found) => {
                setFormats(found);
                setFormatCode((current) =>
                    found.some((item) => item.code === current) ? current : (found[0]?.code ?? ""),
                );
            })
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar los formatos")));
    }, [config.reportType, stageKey]);

    // a format change brings its grid
    useEffect(() => {
        if (options) setGrid(String(options.grid_columns ?? DEFAULT_GRID));
    }, [options]);

    const query = useMemo<DatasetQuery | null>(() => {
        // (with several campuses, one chosen first; a subject's lists, of a stage)
        if (!yearKey || filterState.campusId === "" || (subjects && !stageKey) || !gridValid) return null;
        return {
            filters: toFilters(filterState),
            format_code: formatCode || null,
            grid_columns: gridNumber,
            ...(subjects ? {} : { include_withdrawn: withWithdrawn }),
        };
    }, [filterState, formatCode, gridNumber, gridValid, withWithdrawn, subjects, core.programKeys, core.modalityKeys]);

    const load = useCallback(async () => {
        if (!query) return;
        try {
            setLoading(true);
            setListing(await getClassListDataset(config.dataset, query, false));
            setError(null);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudieron consultar las listas"));
        } finally {
            setLoading(false);
        }
    }, [query, config.dataset]);

    // one list: its group's (a list without group: its grade's, only it) or
    // its subject's
    const openQuery = useCallback(
        (group: ClassListGroup): DatasetQuery | null => {
            if (!query) return null;
            const header = group.header;
            if (subjects) {
                return header.root_course_id
                    ? {
                          ...query,
                          filters: {
                              ...query.filters,
                              course_id: header.root_course_id,
                              acta_course_id: header.course_id ?? header.root_course_id,
                          },
                      }
                    : null;
            }
            return {
                ...query,
                filters: {
                    ...query.filters,
                    academic_stage_id: header.academic_stage_id ?? query.filters.academic_stage_id,
                    ...(header.group_id
                        ? { group_id: header.group_id }
                        : { program_year_id: header.program_year_id ?? undefined }),
                },
            };
        },
        [query, subjects],
    );

    // the query changed: what's shown is no longer it
    useEffect(() => {
        setListing(null);
        setOpened(null);
        setPreview(null);
    }, [query]);

    const open = async (group: ClassListGroup) => {
        const one = openQuery(group);
        if (!one) return;
        setOpened(group);
        setPreview(null);
        try {
            setPreviewLoading(true);
            const found = await getClassListDataset(config.dataset, one);
            setPreview(found.groups.find((item) => listKey(item) === listKey(group)) ?? found.groups[0] ?? null);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo abrir la lista"));
        } finally {
            setPreviewLoading(false);
        }
    };

    const print = async (output: ReportOutput, group?: ClassListGroup) => {
        const printed = group ? openQuery(group) : query;
        if (!printed) return;
        try {
            setPrinting(`${output}:${group ? listKey(group) : "*"}`);
            setPrintError(null);
            await printAcademicReport(printed, output, config.dataset);
        } catch (err) {
            setPrintError(await printErrorMessage(err));
        } finally {
            setPrinting(null);
        }
    };

    // a list without group (by grade) is printed with every list
    const printable = (group?: ClassListGroup) => !group || subjects || !!group.header.group_id;

    const PrintButtons = ({ group }: { group?: ClassListGroup }) =>
        printable(group) ? (
            <div className="flex flex-wrap gap-1">
                {outputs.map((output) => {
                    const busy = printing === `${output}:${group ? listKey(group) : "*"}`;
                    return (
                        <button
                            key={output}
                            type="button"
                            className={`btn btn-sm ${group ? "btn-ghost" : "btn-outline"}`}
                            disabled={!!printing}
                            title={group ? `Imprimir esta lista en ${OUTPUT_LABELS[output].label}` : undefined}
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
        ) : (
            <span className="text-base-content/60 text-xs">Se imprime con todas</span>
        );

    const groups = listing?.groups ?? [];
    const withExtra = !!preview && (preview.header.divisible || preview.header.is_block);
    const shownGrid = Math.min(listing?.grid_columns ?? 0, PREVIEW_GRID);

    return (
        <>
            <PageTitle title={config.title} />
            <div className="mt-5 space-y-4">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body gap-4">
                        <ErrorAlert message={core.error} />
                        <ReportFilterBar
                            value={filterState}
                            onChange={setFilterState}
                            core={core}
                            withTeacher={subjects}
                            stageRequired={subjects}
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
                                placeholder="Lista genérica"
                                hint={
                                    formats.length === 0
                                        ? "Sin formatos configurados: se usa la lista genérica."
                                        : undefined
                                }
                            />
                            <TextField
                                label="Columnas de la cuadrícula"
                                type="number"
                                inputMode="numeric"
                                step="1"
                                value={grid}
                                onChange={setGrid}
                                hint={
                                    gridValid
                                        ? "Columnas vacías al lado de cada alumno (0: sin cuadrícula)."
                                        : `De 0 a ${MAX_GRID}.`
                                }
                            />
                            {!subjects && (
                                <div className="flex items-end pb-1">
                                    <CheckboxField
                                        label="Incluir bajas"
                                        checked={withWithdrawn}
                                        onChange={setWithWithdrawn}
                                    />
                                </div>
                            )}
                        </div>
                        <div className="mt-2 flex justify-end">
                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={!query || loading}
                                onClick={load}>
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

                {listing && !opened && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            {groups.length > 0 && (
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-base-content/70 text-sm">
                                        {groups.length} {groups.length === 1 ? config.one : config.many}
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
                                            {subjects && <th>Materia</th>}
                                            <th>Grupo</th>
                                            {subjects ? <th>Profesores</th> : <th>Grado</th>}
                                            <th className="text-right">Alumnos</th>
                                            {listing.include_withdrawn && <th className="text-right">Bajas</th>}
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {groups.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="text-base-content/60 py-4 text-center">
                                                    {config.empty}
                                                </td>
                                            </tr>
                                        ) : (
                                            groups.map((group) => (
                                                <tr key={listKey(group)}>
                                                    {subjects && (
                                                        <td>
                                                            <button
                                                                type="button"
                                                                className="link link-hover text-left"
                                                                onClick={() => open(group)}>
                                                                {subjectOf(group)}
                                                            </button>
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
                                                        </td>
                                                    )}
                                                    <td>
                                                        {subjects ? (
                                                            groupOf(group)
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="link link-hover text-left"
                                                                onClick={() => open(group)}>
                                                                {groupOf(group)}
                                                            </button>
                                                        )}
                                                        <div className="text-base-content/60 text-xs">
                                                            {[
                                                                group.header.academic_stage_name,
                                                                group.header.academic_program_name,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(" · ")}
                                                        </div>
                                                    </td>
                                                    <td className="text-sm">
                                                        {subjects ? teachersOf(group) : group.header.program_year_name}
                                                    </td>
                                                    <td className="text-right">{group.students}</td>
                                                    {listing.include_withdrawn && (
                                                        <td className="text-right">{group.withdrawn ?? 0}</td>
                                                    )}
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
                                        Listas
                                    </button>
                                    <h3 className="text-lg font-medium">
                                        {[subjects ? subjectOf(opened) : null, groupOf(opened)]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </h3>
                                    {subjects && <p className="text-base-content/70 text-sm">{teachersOf(opened)}</p>}
                                </div>
                                <PrintButtons group={opened} />
                            </div>
                            <ErrorAlert message={printError} />
                            {previewLoading && !preview ? (
                                <div className="py-8 text-center">
                                    <span className="loading loading-spinner"></span>
                                </div>
                            ) : (
                                preview && (
                                    <div className="border-base-300 rounded-box overflow-x-auto border">
                                        <table className="table-xs table">
                                            <thead className="bg-base-200">
                                                <tr>
                                                    <th className="w-10 text-right">No.</th>
                                                    <th>Folio</th>
                                                    <th>Alumno</th>
                                                    {withExtra && (
                                                        <th>{preview.header.divisible ? "Especialidad" : "Grupo"}</th>
                                                    )}
                                                    {listing?.include_withdrawn && <th>Estatus</th>}
                                                    {Array.from({ length: shownGrid }, (_, index) => (
                                                        <th key={index} className="border-base-300 w-6 border-l"></th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {(preview.rows ?? []).map((row) => (
                                                    <tr
                                                        key={row.person_id}
                                                        className={row.withdrawn ? "text-base-content/50" : undefined}>
                                                        <td className="text-right">{row.number}</td>
                                                        <td>{row.person_id}</td>
                                                        <td>{row.student_name}</td>
                                                        {withExtra && (
                                                            <td>
                                                                {preview.header.divisible
                                                                    ? row.specialty
                                                                    : row.student_group}
                                                            </td>
                                                        )}
                                                        {listing?.include_withdrawn && (
                                                            <td>
                                                                {row.withdrawn && (
                                                                    <span className="badge badge-warning badge-sm">
                                                                        Baja {day(row.withdrawn_on)}
                                                                    </span>
                                                                )}
                                                            </td>
                                                        )}
                                                        {Array.from({ length: shownGrid }, (_, index) => (
                                                            <td key={index} className="border-base-300 border-l"></td>
                                                        ))}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                        <div className="text-base-content/70 p-2 text-sm">
                                            Alumnos: {preview.students}
                                            {listing?.include_withdrawn && ` · Bajas: ${preview.withdrawn ?? 0}`}
                                            {(listing?.grid_columns ?? 0) > PREVIEW_GRID &&
                                                ` · La vista muestra ${PREVIEW_GRID} de las ${listing?.grid_columns} columnas de la cuadrícula; la impresión, todas.`}
                                        </div>
                                    </div>
                                )
                            )}
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
