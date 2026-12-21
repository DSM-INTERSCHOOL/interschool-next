"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { PageTitle } from "@/components/PageTitle";
import {
    Classifier,
    DatasetQuery,
    ReportCard,
    ReportCardDataset,
    ReportCardOptions,
    ReportFormat,
    ReportOutput,
} from "@/interfaces/IAcademicReport";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    REPORT_CARD_DATASET,
    getDatasetInfo,
    getReportCardDataset,
    getReportFormats,
    printAcademicReport,
    printErrorMessage,
} from "@/services/academicReport.service";

import { ErrorAlert, FieldShell, SelectField, TextField } from "../../components/FormFields";
import { FreshnessBanner, isPending } from "../actas/components/FreshnessBanner";
import {
    EMPTY_REPORT_FILTERS,
    ReportFilterBar,
    ReportFilterState,
    useReportFilterKeys,
} from "../actas/components/ReportFilterBar";
import { ReportCardPreview } from "./components/ReportCardPreview";

const REPORT_TYPE = "BOLETA";
const REFRESH_MS = 5000;

const CLASSIFIER_LABELS: Record<Classifier, string> = { ACADEMY: "Academia", CATEGORY: "Categoría" };
const LEVEL_OPTIONS = [0, 1, 2, 3, 4].map((level) => ({
    value: String(level),
    label: level === 0 ? "Solo las materias" : `Materias y ${level} nivel${level === 1 ? "" : "es"} de subcursos`,
}));

const OUTPUT_LABELS: Record<ReportOutput, { label: string; icon: string }> = {
    PDF: { label: "PDF", icon: "lucide--file-text" },
    XLSX: { label: "Excel", icon: "lucide--file-spreadsheet" },
    CSV: { label: "CSV", icon: "lucide--file" },
};

// today, YYYY-MM-DD (local)
const today = () => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const cardKey = (card: ReportCard) => `${card.key.person}|${card.key.group ?? ""}`;

// Boletas: one per student, the subjects in rows (grouped by category and/or
// academy, each group with its average, and the general one; with the
// sub-courses below their subject down to the levels chosen) and every term
// in columns (a fixed layout), filled with every captured grade (by default)
// or, considering the date, those published by it, with the final column. Opening a
// student shows the boleta as it's printed; printing is for one student or
// every listed one (one after another).
export default function BoletasPage() {
    const { core, toFilters } = useReportFilterKeys();
    const [filterState, setFilterState] = useState<ReportFilterState>(EMPTY_REPORT_FILTERS);
    const [formats, setFormats] = useState<ReportFormat[]>([]);
    const [defaultOptions, setDefaultOptions] = useState<ReportCardOptions | null>(null);
    const [formatCode, setFormatCode] = useState("");
    const [asOf, setAsOf] = useState(today());
    // only the terms published by asOf (default: every grade, the date ignored)
    const [considerDate, setConsiderDate] = useState(false);
    const [classifiers, setClassifiers] = useState<Classifier[]>([]);
    const [fields, setFields] = useState<string[]>([]);
    const [maxLevel, setMaxLevel] = useState(0);
    const [listing, setListing] = useState<ReportCardDataset | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [opened, setOpened] = useState<ReportCard | null>(null);
    const [preview, setPreview] = useState<ReportCardDataset | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [printing, setPrinting] = useState<string | null>(null);
    const [printError, setPrintError] = useState<string | null>(null);

    const { yearKey, stageKey } = filterState;
    const format = formats.find((item) => item.code === formatCode) ?? null;
    const options = (format?.options as unknown as ReportCardOptions | undefined) ?? defaultOptions;
    const outputs = (format?.output_formats ?? (["PDF", "XLSX"] as ReportOutput[])).filter(
        (output) => output !== "CSV",
    );
    const offered = options?.classifiers ?? [];
    const offeredFields = options?.columns ?? [];
    const formatLevel = options?.max_level ?? 0;

    useEffect(() => {
        getDatasetInfo(REPORT_CARD_DATASET)
            .then((info) => setDefaultOptions((info?.default_options as unknown as ReportCardOptions) ?? null))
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

    // a format brings its grouping, its fields and its sub-courses' levels
    useEffect(() => {
        if (!options) return;
        setClassifiers(options.classifiers_default ?? []);
        setFields(
            (options.columns ?? [])
                .filter((column) => column.field === "mark" || column.default !== false)
                .map((column) => column.field),
        );
        setMaxLevel(options.max_level ?? 0);
    }, [options]);

    const query = useMemo<DatasetQuery | null>(() => {
        // (the stage, always)
        if (!yearKey || filterState.campusId === "" || !stageKey || !asOf) return null;
        return {
            filters: toFilters(filterState),
            format_code: formatCode || null,
            as_of: asOf,
            ...(considerDate ? {} : { ignore_publication: true }),
            classifiers: offered.filter((level) => classifiers.includes(level)),
            ...(offeredFields.length > 1 ? { columns: fields } : {}),
            // the sub-courses' levels, when not the format's
            ...(options && !options.max_level_fixed && maxLevel !== formatLevel
                ? maxLevel === 0
                    ? { subcourses: "NONE" as const }
                    : { subcourses: "ROWS" as const, max_level: maxLevel }
                : {}),
        };
    }, [
        filterState,
        formatCode,
        asOf,
        considerDate,
        classifiers,
        offered.join(),
        fields.join(),
        offeredFields.length,
        maxLevel,
        formatLevel,
        options?.max_level_fixed,
        core.programKeys,
        core.modalityKeys,
    ]);

    const load = useCallback(
        async (quiet = false) => {
            if (!query) return;
            try {
                if (!quiet) setLoading(true);
                setListing(await getReportCardDataset(query, false));
                setError(null);
            } catch (err) {
                setError(getApiErrorMessage(err, "No se pudieron consultar las boletas"));
            } finally {
                setLoading(false);
            }
        },
        [query],
    );

    // one student's boleta
    const cardQuery = useCallback(
        (card: ReportCard): DatasetQuery | null =>
            query
                ? {
                      ...query,
                      filters: {
                          ...query.filters,
                          person_id: card.key.person,
                          ...(card.key.group ? { group_id: card.key.group } : {}),
                      },
                  }
                : null,
        [query],
    );

    const loadPreview = useCallback(
        async (card: ReportCard, quiet = false) => {
            const one = cardQuery(card);
            if (!one) return;
            try {
                if (!quiet) setPreviewLoading(true);
                setPreview(await getReportCardDataset(one));
            } catch (err) {
                setError(getApiErrorMessage(err, "No se pudo abrir la boleta"));
            } finally {
                setPreviewLoading(false);
            }
        },
        [cardQuery],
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

    const open = (card: ReportCard) => {
        setOpened(card);
        setPreview(null);
        loadPreview(card);
    };

    const print = async (output: ReportOutput, card?: ReportCard) => {
        const printed = card ? cardQuery(card) : query;
        if (!printed) return;
        try {
            setPrinting(`${output}:${card ? cardKey(card) : "*"}`);
            setPrintError(null);
            await printAcademicReport(printed, output, REPORT_CARD_DATASET);
        } catch (err) {
            setPrintError(await printErrorMessage(err));
        } finally {
            setPrinting(null);
        }
    };

    const PrintButtons = ({ card }: { card?: ReportCard }) => (
        <div className="flex flex-wrap gap-1">
            {outputs.map((output) => {
                const busy = printing === `${output}:${card ? cardKey(card) : "*"}`;
                return (
                    <button
                        key={output}
                        type="button"
                        className={`btn btn-sm ${card ? "btn-ghost" : "btn-outline"}`}
                        disabled={!!printing}
                        onClick={() => print(output, card)}>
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

    const cards = listing?.groups ?? [];
    const previewCard = preview?.groups[0] ?? null;
    const finalText = options?.final.show
        ? options.final.fallback === "AVERAGE"
            ? "la calificación final del historial una vez publicada; antes, el promedio de los periodos mostrados"
            : "la calificación final del historial una vez publicada"
        : null;

    return (
        <>
            <PageTitle title="Boletas de calificaciones" />
            <div className="mt-5 space-y-4">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body gap-4">
                        <ErrorAlert message={core.error} />
                        <ReportFilterBar
                            value={filterState}
                            onChange={setFilterState}
                            core={core}
                            withTeacher={false}
                            stageRequired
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
                                placeholder="Boleta genérica"
                            />
                            {offered.length > 0 && (
                                <FieldShell
                                    label="Agrupar materias por"
                                    hint={
                                        options?.classifiers_fixed
                                            ? "Este formato fija la agrupación."
                                            : "Cada grupo lleva su promedio."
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
                                            </label>
                                        ))}
                                    </div>
                                </FieldShell>
                            )}
                            {offeredFields.length > 1 && (
                                <FieldShell
                                    label="Columnas por periodo"
                                    className="md:col-span-2"
                                    hint="Los promedios son de la calificación; las faltas se suman.">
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
                            {!options?.max_level_fixed && (
                                <SelectField
                                    label="Subcursos"
                                    value={String(maxLevel)}
                                    options={LEVEL_OPTIONS}
                                    onChange={(value) => setMaxLevel(Number(value || 0))}
                                    placeholder="Solo las materias"
                                    hint="Debajo de cada materia, con su propia calificación"
                                />
                            )}
                            {options?.publication !== "ALL" && (
                                // its own row, the last
                                <div className="grid grid-cols-1 gap-3 md:col-span-4 md:grid-cols-4">
                                    <FieldShell
                                        label="Fecha de publicación"
                                        hint={
                                            considerDate
                                                ? "Solo los periodos publicados a la fecha."
                                                : "Se llenan todos los periodos con calificación capturada."
                                        }>
                                        <label className="label cursor-pointer justify-start gap-2 pt-2 text-sm">
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-sm"
                                                checked={considerDate}
                                                onChange={(event) => setConsiderDate(event.target.checked)}
                                            />
                                            Considerar la fecha
                                        </label>
                                    </FieldShell>
                                    {considerDate && (
                                        <TextField
                                            label="Fecha de impresión"
                                            type="date"
                                            value={asOf}
                                            onChange={setAsOf}
                                            hint="Salen todos los periodos; se llenan los publicados a esta fecha."
                                        />
                                    )}
                                </div>
                            )}
                        </div>
                        {finalText && (
                            <p className="text-base-content/60 text-xs">
                                Columna «{options?.final.label}»: {finalText}.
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
                            {cards.length > 0 && (
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-base-content/70 text-sm">
                                        {cards.length} {cards.length === 1 ? "boleta" : "boletas"}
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
                                            <th>No.</th>
                                            <th>Alumno</th>
                                            <th>Grupo</th>
                                            <th>Periodos</th>
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {cards.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="text-base-content/60 py-4 text-center">
                                                    No hay alumnos con estos filtros.
                                                </td>
                                            </tr>
                                        ) : (
                                            cards.map((card) => (
                                                <tr key={cardKey(card)}>
                                                    <td>{card.header.number}</td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="link link-hover text-left"
                                                            onClick={() => open(card)}>
                                                            {card.header.student_name || card.key.person}
                                                        </button>
                                                    </td>
                                                    <td>{card.header.group_name || card.header.group_id}</td>
                                                    <td className="text-xs">
                                                        {card.terms
                                                            .filter((term) => term.shown)
                                                            .map((term) => (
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
                                                        <PrintButtons card={card} />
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
                                        Alumnos
                                    </button>
                                    <div className="text-base-content/70 flex flex-wrap gap-3 text-xs">
                                        <span className="text-error">En rojo: reprobada</span>
                                    </div>
                                </div>
                                <PrintButtons card={opened} />
                            </div>
                            <ErrorAlert message={printError} />
                            {previewLoading && !preview ? (
                                <div className="py-8 text-center">
                                    <span className="loading loading-spinner"></span>
                                </div>
                            ) : previewCard ? (
                                <ReportCardPreview card={previewCard} />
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
