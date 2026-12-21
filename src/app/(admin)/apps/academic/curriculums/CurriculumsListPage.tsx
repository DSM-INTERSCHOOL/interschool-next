"use client";

import { useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { getApiErrorMessage } from "@/lib/apiError";

import { CampusField } from "../components/CampusField";
import { ErrorAlert } from "../components/FormFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import { CURRICULUMS_PATH, curriculumPath, statusBadgeClass } from "./constants";
import { useCurriculums } from "./hooks";

export default function CurriculumsListPage() {
    const {
        curriculums: allCurriculums,
        totalCount,
        search,
        setSearch,
        academicStageId,
        setAcademicStageId,
        hasFilters,
        loading,
        error,
        removeCurriculum,
    } = useCurriculums();
    const campus = useCampusSelection();
    const { stages, stageLabel, programLabel } = useAcademicOptions(campus.filter);
    // with a campus, only the rows of its stages (a stage of none: shown)
    const curriculums = useMemo(() => {
        if (campus.filter === undefined) return allCurriculums;
        const keys = new Set(stages.map((stage) => stage.value));
        return allCurriculums.filter(
            (curriculum) => !curriculum.academic_stage_id || keys.has(curriculum.academic_stage_id),
        );
    }, [allCurriculums, stages, campus.filter]);
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const curriculumToDelete = curriculums.find((curriculum) => curriculum.curriculum_id === deleteId) ?? null;

    const handleDelete = async () => {
        if (deleteId === null) return;
        try {
            setDeleteLoading(true);
            setDeleteError(null);
            await removeCurriculum(deleteId);
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "Error al eliminar el plan de estudios"));
        } finally {
            setDeleteLoading(false);
            setDeleteId(null);
        }
    };

    return (
        <>
            <PageTitle title="Planes de estudio" />
            <div className="mt-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                                <label className="input input-sm flex w-full items-center gap-2 sm:w-72">
                                    <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                                    <input
                                        type="text"
                                        placeholder="Buscar por clave o nombre"
                                        className="grow"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        onKeyDown={(e) => e.key === "Escape" && setSearch("")}
                                    />
                                    {search && (
                                        <button
                                            type="button"
                                            onClick={() => setSearch("")}
                                            className="text-base-content/50 hover:text-base-content flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full"
                                            title="Cancelar búsqueda"
                                            aria-label="Cancelar búsqueda">
                                            <span className="iconify lucide--x size-3.5"></span>
                                        </button>
                                    )}
                                </label>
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
                            <Link href={`${CURRICULUMS_PATH}/create`} className="btn btn-primary">
                                <span className="iconify lucide--plus size-5"></span>
                                Nuevo Plan de estudios
                            </Link>
                        </div>

                        <ErrorAlert message={deleteError} />

                        {loading && totalCount === 0 ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando planes de estudio..." />
                            </div>
                        ) : error ? (
                            <ErrorAlert message={error} />
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="table-zebra table w-full">
                                    <thead>
                                        <tr>
                                            <th>Clave</th>
                                            <th>Nombre</th>
                                            <th>Nivel</th>
                                            <th>Programa</th>
                                            <th>Vigencia</th>
                                            <th>Estado</th>
                                            <th className="text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {curriculums.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="text-base-content/60 py-12 text-center">
                                                    {hasFilters
                                                        ? "No hay planes de estudio que coincidan con la búsqueda"
                                                        : "No hay planes de estudio registrados"}
                                                </td>
                                            </tr>
                                        ) : (
                                            curriculums.map((curriculum) => (
                                                <tr key={curriculum.curriculum_id}>
                                                    <td className="font-mono text-sm whitespace-nowrap">
                                                        {curriculum.curriculum_id}
                                                    </td>
                                                    <td className="min-w-56">
                                                        <Link
                                                            href={curriculumPath(curriculum.curriculum_id)}
                                                            className="link link-hover font-medium">
                                                            {curriculum.curriculum_name}
                                                        </Link>
                                                    </td>
                                                    <td className="whitespace-nowrap">
                                                        {stageLabel(curriculum.academic_stage_id)}
                                                    </td>
                                                    <td className="whitespace-nowrap">
                                                        {programLabel(curriculum.academic_program_id)}
                                                    </td>
                                                    <td className="whitespace-nowrap">
                                                        {curriculum.effective_date?.slice(0, 10) || "—"}
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={`badge badge-sm whitespace-nowrap ${statusBadgeClass(curriculum.status)}`}>
                                                            {curriculum.status || "—"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <div className="flex justify-end gap-1">
                                                            <Link
                                                                href={curriculumPath(curriculum.curriculum_id)}
                                                                className="btn btn-ghost btn-xs"
                                                                title="Ver materias">
                                                                <span className="iconify lucide--list-tree size-4"></span>
                                                            </Link>
                                                            <Link
                                                                href={`${curriculumPath(curriculum.curriculum_id)}/edit`}
                                                                className="btn btn-ghost btn-xs"
                                                                title="Editar">
                                                                <span className="iconify lucide--pencil size-4"></span>
                                                            </Link>
                                                            <button
                                                                className="btn btn-ghost btn-xs text-error"
                                                                title="Eliminar"
                                                                onClick={() => setDeleteId(curriculum.curriculum_id)}>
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
                        )}
                    </div>
                </div>
            </div>

            <DeleteConfirmationModal
                isOpen={deleteId !== null}
                onClose={() => setDeleteId(null)}
                onConfirm={handleDelete}
                title="Eliminar plan de estudios"
                message="¿Estás seguro de que deseas eliminar este plan de estudios? Las materias asignadas al plan no se eliminan."
                itemName={
                    curriculumToDelete
                        ? `${curriculumToDelete.curriculum_id} — ${curriculumToDelete.curriculum_name}`
                        : undefined
                }
                loading={deleteLoading}
            />
        </>
    );
}
