"use client";

import { useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { TermRead } from "@/interfaces/ITerm";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { copyTermsToCampus } from "@/services/term.service";

import { CampusField } from "../components/CampusField";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert } from "../components/FormFields";
import { SelectOption, useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import { useAcademicYearOptions } from "../hooks/useCoreGroups";
import {
    TERM_DATE_STATUS,
    TERM_TYPE_OPTIONS,
    formatDateTime,
    optionLabel,
    termCreatePath,
    termDateStatus,
    termEditPath,
    termKeyOf,
} from "./constants";
import { useTerms } from "./hooks";

interface TermsListPageProps {
    initialYear?: string;
    initialStage?: string;
}

// Core's current years plus any year the loaded terms use.
const mergeYears = (years: SelectOption[], extra: string[]): SelectOption[] => {
    const known = new Set(years.map((year) => year.value));
    const missing = [...new Set(extra.filter((year) => year && !known.has(year)))].map((year) => ({
        value: year,
        label: year,
    }));
    return [...years, ...missing].sort((a, b) => b.value.localeCompare(a.value));
};

export default function TermsListPage({ initialYear, initialStage }: TermsListPageProps) {
    const campus = useCampusSelection();
    const { stages, stageLabel, programLabel } = useAcademicOptions(campus.filter);
    const { years } = useAcademicYearOptions({ keep: initialYear });
    const stageOrder = useMemo(() => stages.map((stage) => stage.value), [stages]);
    const {
        terms,
        rows: allRows,
        academicYearId,
        setAcademicYearId,
        academicStageId,
        setAcademicStageId,
        search,
        setSearch,
        hasFilters,
        loading,
        error,
        removeTerm,
        reload,
    } = useTerms(stageOrder, initialYear, initialStage, campus.filter);
    const manyCampuses = campus.options.length > 1;
    const campusName = (campusId?: string | null) =>
        campusId ? (campus.options.find((option) => option.value === campusId)?.label ?? campusId) : "General";
    // with a campus, only the rows of its stages (a stage of none: shown);
    // when the stage says the campus, each stage's terms that its campus
    // takes: its own, if it has them for the year, or the general ones
    const { byStage, campusOfStage } = campus;
    const rows = useMemo(() => {
        if (byStage) {
            const own = new Set(
                allRows
                    .filter((term) => term.campus_id && term.campus_id === campusOfStage(term.academic_stage_id))
                    .map((term) => `${term.academic_year_id}|${term.academic_stage_id}`),
            );
            return allRows.filter((term) =>
                own.has(`${term.academic_year_id}|${term.academic_stage_id}`)
                    ? term.campus_id === campusOfStage(term.academic_stage_id)
                    : !term.campus_id,
            );
        }
        if (campus.filter === undefined) return allRows;
        const keys = new Set(stages.map((stage) => stage.value));
        return allRows.filter((term) => !term.academic_stage_id || keys.has(term.academic_stage_id));
    }, [allRows, stages, campus.filter, byStage, campusOfStage]);
    const [toDelete, setToDelete] = useState<TermRead | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    // Copying the stage's general terms into the campus, to give it its own.
    const [copying, setCopying] = useState(false);
    const [copyLoading, setCopyLoading] = useState(false);
    const [copyError, setCopyError] = useState<string | null>(null);
    const chosenCampus = !manyCampuses ? "" : byStage ? (campusOfStage(academicStageId) ?? "") : campus.campusId;
    const canCopy =
        !!chosenCampus &&
        !!academicYearId &&
        !!academicStageId &&
        rows.length > 0 &&
        !rows.some((term) => term.campus_id === chosenCampus);
    const ownTerms = !!chosenCampus && rows.some((term) => term.campus_id === chosenCampus);

    const yearOptions = useMemo(
        () => mergeYears(years, [academicYearId, ...terms.map((term) => term.academic_year_id)]),
        [years, academicYearId, terms],
    );

    const handleDelete = async () => {
        if (!toDelete) return;
        try {
            setDeleteLoading(true);
            setDeleteError(null);
            await removeTerm(termKeyOf(toDelete));
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "Error al eliminar el periodo"));
        } finally {
            setDeleteLoading(false);
            setToDelete(null);
        }
    };

    const handleCopy = async () => {
        try {
            setCopyLoading(true);
            setCopyError(null);
            await copyTermsToCampus({
                schoolId: getOrgConfig().schoolId,
                academicYearId,
                academicStageId,
                campusId: chosenCampus,
            });
            await reload();
        } catch (err) {
            setCopyError(getApiErrorMessage(err, "No se pudieron copiar los periodos"));
        } finally {
            setCopyLoading(false);
            setCopying(false);
        }
    };

    const firstLoad = loading && terms.length === 0;

    return (
        <>
            <PageTitle title="Periodos de calificación" />
            <div className="mt-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                            <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
                                <div className="flex w-full flex-col gap-1 sm:w-44">
                                    <span className="text-base-content/70 text-sm">Ciclo escolar</span>
                                    <select
                                        className="select select-sm w-full sm:w-44"
                                        value={academicYearId}
                                        onChange={(e) => setAcademicYearId(e.target.value)}
                                        aria-label="Filtrar por ciclo escolar">
                                        <option value="">Todos los ciclos</option>
                                        {yearOptions.map((year) => (
                                            <option key={year.value} value={year.value}>
                                                {year.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <CampusField campus={campus} compact onChange={() => setAcademicStageId("")} />
                                <div className="flex w-full flex-col gap-1 sm:w-48">
                                    <span className="text-base-content/70 text-sm">Nivel</span>
                                    <select
                                        className="select select-sm w-full sm:w-48"
                                        value={academicStageId}
                                        onChange={(e) => setAcademicStageId(e.target.value)}
                                        aria-label="Filtrar por nivel académico">
                                        <option value="">Todos los niveles</option>
                                        {stages.map((stage) => (
                                            <option key={stage.value} value={stage.value}>
                                                {stage.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="flex w-full flex-col gap-1 sm:w-64">
                                    <span className="text-base-content/70 text-sm">Buscar</span>
                                    <label className="input input-sm flex w-full items-center gap-2 sm:w-64">
                                        <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                                        <input
                                            type="text"
                                            placeholder="Buscar por clave o descripción"
                                            className="grow"
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            onKeyDown={(e) => e.key === "Escape" && setSearch("")}
                                        />
                                    </label>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {canCopy && (
                                    <button
                                        className="btn btn-outline"
                                        onClick={() => setCopying(true)}
                                        title="Para cambiar los periodos de este plantel sin afectar a los demás">
                                        <span className="iconify lucide--copy size-5"></span>
                                        Periodos propios del plantel
                                    </button>
                                )}
                                <Link
                                    href={termCreatePath(
                                        academicYearId,
                                        academicStageId,
                                        ownTerms ? chosenCampus : undefined,
                                    )}
                                    className="btn btn-primary">
                                    <span className="iconify lucide--plus size-5"></span>
                                    Nuevo periodo
                                </Link>
                            </div>
                        </div>

                        {manyCampuses && chosenCampus && academicYearId && academicStageId && rows.length > 0 && (
                            <p className="text-base-content/70 mb-3 text-sm">
                                {ownTerms
                                    ? `El plantel ${campusName(chosenCampus)} tiene periodos propios de este nivel y ciclo: los cambios aquí no afectan a los demás planteles.`
                                    : `El plantel ${campusName(chosenCampus)} usa los periodos generales de este nivel y ciclo: cambiarlos afecta a todos los planteles sin periodos propios.`}
                            </p>
                        )}

                        <ErrorAlert message={deleteError} />
                        <ErrorAlert message={copyError} />

                        {firstLoad ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando periodos..." />
                            </div>
                        ) : error ? (
                            <ErrorAlert message={error} />
                        ) : (
                            <>
                                <div className="overflow-x-auto">
                                    <table className="table-zebra table w-full">
                                        <thead>
                                            <tr>
                                                <th>Ciclo</th>
                                                <th>Clave</th>
                                                <th>Descripción</th>
                                                <th>Nivel</th>
                                                {manyCampuses && <th>Plantel</th>}
                                                <th>Programa</th>
                                                <th>Tipo</th>
                                                <th>Estado</th>
                                                <th>Apertura</th>
                                                <th>Cierre</th>
                                                <th>Publicación</th>
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {rows.length === 0 ? (
                                                <tr>
                                                    <td
                                                        colSpan={manyCampuses ? 12 : 11}
                                                        className="text-base-content/60 py-12 text-center">
                                                        {hasFilters
                                                            ? "No hay periodos que coincidan con los filtros"
                                                            : "No hay periodos registrados"}
                                                    </td>
                                                </tr>
                                            ) : (
                                                rows.map((term) => (
                                                    <tr
                                                        key={`${term.academic_year_id}-${term.academic_stage_id}-${term.campus_id ?? ""}-${term.term_id}`}>
                                                        <td className="whitespace-nowrap">{term.academic_year_id}</td>
                                                        <td className="font-mono text-sm">{term.term_id}</td>
                                                        <td className="min-w-32">{term.description || "—"}</td>
                                                        <td className="whitespace-nowrap">
                                                            {stageLabel(term.academic_stage_id)}
                                                        </td>
                                                        {manyCampuses && (
                                                            <td className="whitespace-nowrap">
                                                                {term.campus_id ? (
                                                                    campusName(term.campus_id)
                                                                ) : (
                                                                    <span
                                                                        className="text-base-content/60"
                                                                        title="De todos los planteles sin periodos propios del nivel y ciclo">
                                                                        General
                                                                    </span>
                                                                )}
                                                            </td>
                                                        )}
                                                        <td className="whitespace-nowrap">
                                                            {programLabel(term.academic_program_id)}
                                                        </td>
                                                        <td className="whitespace-nowrap">
                                                            {optionLabel(TERM_TYPE_OPTIONS, term.type)}
                                                        </td>
                                                        <td>
                                                            {(() => {
                                                                const status =
                                                                    TERM_DATE_STATUS[
                                                                        termDateStatus(
                                                                            term.opening_time,
                                                                            term.closing_time,
                                                                        )
                                                                    ];
                                                                return (
                                                                    <span className="flex items-center gap-1">
                                                                        <span
                                                                            title="Según sus fechas de apertura y cierre"
                                                                            className={`badge badge-sm badge-soft whitespace-nowrap ${status.badge}`}>
                                                                            {status.label}
                                                                        </span>
                                                                        {!!term.active_extensions && (
                                                                            <span
                                                                                title="Extensiones de captura vigentes para algunos profesores"
                                                                                className="badge badge-sm badge-soft badge-warning whitespace-nowrap">
                                                                                +{term.active_extensions} ext.
                                                                            </span>
                                                                        )}
                                                                    </span>
                                                                );
                                                            })()}
                                                        </td>
                                                        <td className="text-sm whitespace-nowrap">
                                                            {formatDateTime(term.opening_time)}
                                                        </td>
                                                        <td className="text-sm whitespace-nowrap">
                                                            {formatDateTime(term.closing_time)}
                                                        </td>
                                                        <td className="text-sm whitespace-nowrap">
                                                            {formatDateTime(term.publication_time)}
                                                        </td>
                                                        <td>
                                                            <div className="flex justify-end gap-1">
                                                                <Link
                                                                    href={termEditPath(termKeyOf(term))}
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Editar">
                                                                    <span className="iconify lucide--pencil size-4"></span>
                                                                </Link>
                                                                <button
                                                                    className="btn btn-ghost btn-xs text-error"
                                                                    title="Eliminar"
                                                                    onClick={() => setToDelete(term)}>
                                                                    <span className="iconify lucide--trash-2 size-4"></span>
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="text-base-content/60 mt-2 text-sm">
                                    {rows.length} {rows.length === 1 ? "periodo" : "periodos"} · ordenados por ciclo,
                                    nivel y clave.
                                </p>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <DeleteConfirmationModal
                isOpen={toDelete !== null}
                onClose={() => setToDelete(null)}
                onConfirm={handleDelete}
                title="Eliminar periodo"
                message="¿Estás seguro de que deseas eliminar este periodo? No se puede eliminar si ya tiene calificaciones."
                itemName={
                    toDelete
                        ? `${toDelete.academic_year_id} · ${toDelete.academic_stage_id}${manyCampuses ? ` · ${campusName(toDelete.campus_id)}` : ""} · ${toDelete.term_id} — ${toDelete.description ?? ""}`
                        : undefined
                }
                loading={deleteLoading}
            />

            <ConfirmModal
                isOpen={copying}
                onClose={() => setCopying(false)}
                onConfirm={handleCopy}
                title="Periodos propios del plantel"
                message={`Se copian los periodos generales de ${stageLabel(academicStageId)} del ciclo ${academicYearId} (con sus fechas y cómo se calculan) al plantel ${campusName(chosenCampus)}. Desde entonces sus grupos usan esos periodos, que se cambian sin afectar a los demás planteles.`}
                confirmLabel="Copiar periodos"
                confirmClass="btn-primary"
                loading={copyLoading}
            />
        </>
    );
}
