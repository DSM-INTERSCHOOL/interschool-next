"use client";

import { useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { GradeConfigRead } from "@/interfaces/IGradeConfig";
import { getApiErrorMessage } from "@/lib/apiError";

import { CampusField } from "../components/CampusField";
import { ErrorAlert } from "../components/FormFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import {
    COURSE_TYPE_OPTIONS,
    TERM_RULE_TYPE_OPTIONS,
    formatDate,
    gradeConfigCreatePath,
    gradeConfigEditPath,
    labelOf,
} from "./constants";
import { useGradeConfigs } from "./hooks/useGradeConfigs";
import { ConfigStatus, describeSettings, fromApi } from "./lib/configForm";

const STATUS_BADGES: Record<ConfigStatus, { label: string; className: string; title: string }> = {
    CURRENT: { label: "Vigente", className: "badge-success", title: "La versión que aplica hoy en su alcance" },
    SCHEDULED: { label: "Programada", className: "badge-info", title: "Aplicará desde su fecha efectiva" },
    REPLACED: {
        label: "Anterior",
        className: "badge-ghost",
        title: "Reemplazada por una versión más reciente; aplica a los periodos que abrieron antes",
    },
};

const typesText = (options: typeof COURSE_TYPE_OPTIONS, types: string[]) =>
    types.map((type) => labelOf(options, type)).join(", ");

export default function GradeConfigsListPage({ initialStage }: { initialStage?: string }) {
    const campus = useCampusSelection();
    const { stages, stageLabel, programLabel, modalities } = useAcademicOptions(campus.filter);
    const stageOrder = useMemo(() => stages.map((stage) => stage.value), [stages]);
    const {
        rows: allRows,
        statuses,
        academicStageId,
        setAcademicStageId,
        loading,
        error,
        removeConfig,
    } = useGradeConfigs(stageOrder, initialStage);
    // with a campus, only the rows of its stages (a stage of none: shown)
    const rows = useMemo(() => {
        if (campus.filter === undefined) return allRows;
        const keys = new Set(stages.map((stage) => stage.value));
        return allRows.filter((config) => !config.academic_stage_id || keys.has(config.academic_stage_id));
    }, [allRows, stages, campus.filter]);
    const [toDelete, setToDelete] = useState<GradeConfigRead | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const modalityLabel = (key?: string | null) =>
        key ? (modalities.find((modality) => modality.value === key)?.label ?? key) : null;

    const handleDelete = async () => {
        if (!toDelete) return;
        try {
            setDeleteLoading(true);
            setDeleteError(null);
            await removeConfig(toDelete.grade_config_id);
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "Error al eliminar la configuración"));
        } finally {
            setDeleteLoading(false);
            setToDelete(null);
        }
    };

    const firstLoad = loading && rows.length === 0;

    return (
        <>
            <PageTitle title="Configuración de calificaciones" />
            <div className="mt-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                                <CampusField campus={campus} bare onChange={() => setAcademicStageId("")} />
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
                            <Link href={gradeConfigCreatePath({ stage: academicStageId })} className="btn btn-primary">
                                <span className="iconify lucide--plus size-5"></span>
                                Nueva configuración
                            </Link>
                        </div>

                        <ErrorAlert message={deleteError} />

                        {firstLoad ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando configuraciones..." />
                            </div>
                        ) : error ? (
                            <ErrorAlert message={error} />
                        ) : (
                            <>
                                <div className="overflow-x-auto">
                                    <table className="table-zebra table w-full">
                                        <thead>
                                            <tr>
                                                <th>Alcance</th>
                                                <th>Desde</th>
                                                <th>Estado</th>
                                                <th>Ajustes generales</th>
                                                <th>Reglas</th>
                                                <th>Clave</th>
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {rows.length === 0 ? (
                                                <tr>
                                                    <td colSpan={7} className="text-base-content/60 py-12 text-center">
                                                        {academicStageId
                                                            ? "Este nivel no tiene configuración: sus calificaciones se capturan con números, con la escala del plan de estudios"
                                                            : "No hay configuraciones registradas"}
                                                    </td>
                                                </tr>
                                            ) : (
                                                rows.map((config) => {
                                                    const status =
                                                        STATUS_BADGES[
                                                            statuses.get(config.grade_config_id) ?? "CURRENT"
                                                        ];
                                                    const narrowing = [
                                                        config.academic_program_id &&
                                                            programLabel(config.academic_program_id),
                                                        modalityLabel(config.academic_modality_id),
                                                        config.program_year_id && `Grado ${config.program_year_id}`,
                                                    ].filter(Boolean);
                                                    const typeRules = config.type_rules ?? [];
                                                    const termRules = config.term_rules ?? [];
                                                    return (
                                                        <tr key={config.grade_config_id}>
                                                            <td className="min-w-40">
                                                                <div className="font-medium">
                                                                    {stageLabel(config.academic_stage_id)}
                                                                </div>
                                                                <div className="text-base-content/60 text-sm">
                                                                    {narrowing.length
                                                                        ? narrowing.join(" · ")
                                                                        : "Todo el nivel"}
                                                                </div>
                                                            </td>
                                                            <td className="whitespace-nowrap">
                                                                {config.effective_date
                                                                    ? formatDate(config.effective_date)
                                                                    : "Siempre"}
                                                            </td>
                                                            <td>
                                                                <span
                                                                    className={`badge badge-sm badge-soft whitespace-nowrap ${status.className}`}
                                                                    title={status.title}>
                                                                    {status.label}
                                                                </span>
                                                            </td>
                                                            <td className="min-w-56 text-sm">
                                                                {describeSettings(fromApi(config).general)}
                                                            </td>
                                                            <td className="min-w-40 text-sm">
                                                                {typeRules.length + termRules.length === 0 ? (
                                                                    <span className="text-base-content/50">—</span>
                                                                ) : (
                                                                    <ul className="space-y-0.5">
                                                                        {typeRules.map((rule, i) => (
                                                                            <li key={`t${i}`}>
                                                                                {typesText(
                                                                                    COURSE_TYPE_OPTIONS,
                                                                                    rule.course_types,
                                                                                )}
                                                                            </li>
                                                                        ))}
                                                                        {termRules.map((rule, i) => (
                                                                            <li key={`p${i}`}>
                                                                                Periodo:{" "}
                                                                                {typesText(
                                                                                    TERM_RULE_TYPE_OPTIONS,
                                                                                    rule.term_types,
                                                                                ).toLowerCase()}
                                                                            </li>
                                                                        ))}
                                                                    </ul>
                                                                )}
                                                            </td>
                                                            <td className="font-mono text-xs">
                                                                {config.grade_config_id}
                                                            </td>
                                                            <td>
                                                                <div className="flex justify-end gap-1">
                                                                    <Link
                                                                        href={gradeConfigEditPath(
                                                                            config.grade_config_id,
                                                                        )}
                                                                        className="btn btn-ghost btn-xs"
                                                                        title="Editar">
                                                                        <span className="iconify lucide--pencil size-4"></span>
                                                                    </Link>
                                                                    <Link
                                                                        href={gradeConfigCreatePath({
                                                                            stage:
                                                                                config.academic_stage_id ?? undefined,
                                                                            from: config.grade_config_id,
                                                                        })}
                                                                        className="btn btn-ghost btn-xs"
                                                                        title="Nueva versión desde una fecha">
                                                                        <span className="iconify lucide--copy-plus size-4"></span>
                                                                    </Link>
                                                                    <button
                                                                        className="btn btn-ghost btn-xs text-error"
                                                                        title="Eliminar"
                                                                        onClick={() => setToDelete(config)}>
                                                                        <span className="iconify lucide--trash-2 size-4"></span>
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="text-base-content/60 mt-2 text-sm">
                                    {rows.length} {rows.length === 1 ? "configuración" : "configuraciones"}. Para
                                    cambiar los ajustes desde una fecha sin alterar los periodos ya calificados, crea
                                    una nueva versión (
                                    <span className="iconify lucide--copy-plus inline-block size-3.5 align-middle"></span>
                                    ).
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
                title="Eliminar configuración"
                message="¿Estás seguro de que deseas eliminar esta configuración? Los cursos de su alcance usarán la versión anterior o, si no hay, la configuración más general (o la escala del plan de estudios)."
                itemName={
                    toDelete ? `${toDelete.grade_config_id} — desde ${formatDate(toDelete.effective_date)}` : undefined
                }
                loading={deleteLoading}
            />
        </>
    );
}
