"use client";

import { useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { getApiErrorMessage } from "@/lib/apiError";

import { CampusField } from "../components/CampusField";
import { Pagination } from "../components/Pagination";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import { CATALOG_SUBJECT_TYPE_OPTIONS, subjectTypeLabel } from "./constants";
import { useSubjects } from "./hooks";

const BASE_PATH = "/apps/academic/subjects";

export default function SubjectsListPage() {
    const campus = useCampusSelection();
    const { stages, academies, categories, departments, faculties, stageLabel } = useAcademicOptions(campus.filter);
    const stageOrder = useMemo(() => stages.map((stage) => stage.value), [stages]);
    const {
        subjects,
        rows,
        totalCount,
        hierarchyError,
        search,
        setSearch,
        clearSearch,
        academicStageId,
        setAcademicStageId,
        subjectType,
        setSubjectType,
        page,
        setPage,
        pageSize,
        setPageSize,
        totalPages,
        hasFilters,
        toggle,
        expandAll,
        collapseAll,
        loading,
        error,
        removeSubject,
    } = useSubjects(stageOrder);
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const subjectToDelete = subjects.find((subject) => subject.subject_id === deleteId) ?? null;
    const nameOf = (options: { value: string; label: string }[], id?: string | null) =>
        id ? (options.find((option) => option.value === id)?.label ?? id) : "—";

    const handleDelete = async () => {
        if (deleteId === null) return;
        try {
            setDeleteLoading(true);
            setDeleteError(null);
            await removeSubject(deleteId);
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "Error al eliminar la materia"));
        } finally {
            setDeleteLoading(false);
            setDeleteId(null);
        }
    };

    const firstLoad = loading && subjects.length === 0;

    return (
        <>
            <PageTitle title="Materias" />
            <div className="mt-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                                <label className="input input-sm flex w-full items-center gap-2 sm:w-72">
                                    <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                                    <input
                                        type="text"
                                        placeholder="Buscar por clave, nombre o etiqueta"
                                        className="grow"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        onKeyDown={(e) => e.key === "Escape" && clearSearch()}
                                    />
                                    {search && (
                                        <button
                                            type="button"
                                            onClick={clearSearch}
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
                                <select
                                    className="select select-sm w-full sm:w-48"
                                    value={subjectType}
                                    onChange={(e) => setSubjectType(e.target.value)}
                                    aria-label="Filtrar por tipo de materia">
                                    <option value="">Todos los tipos</option>
                                    {CATALOG_SUBJECT_TYPE_OPTIONS.map((type) => (
                                        <option key={type.value} value={type.value}>
                                            {type.label}
                                        </option>
                                    ))}
                                </select>
                                <button className="btn btn-ghost btn-sm" onClick={expandAll} title="Expandir todo">
                                    <span className="iconify lucide--chevrons-up-down size-4"></span>
                                </button>
                                <button className="btn btn-ghost btn-sm" onClick={collapseAll} title="Contraer todo">
                                    <span className="iconify lucide--chevrons-down-up size-4"></span>
                                </button>
                            </div>
                            <Link href={`${BASE_PATH}/create`} className="btn btn-primary">
                                <span className="iconify lucide--plus size-5"></span>
                                Nueva Materia
                            </Link>
                        </div>

                        {deleteError && (
                            <div className="alert alert-error mb-4">
                                <span className="iconify lucide--alert-circle size-6"></span>
                                <div>{deleteError}</div>
                            </div>
                        )}

                        {hierarchyError && (
                            <div className="alert alert-warning mb-4">
                                <span className="iconify lucide--alert-triangle size-6"></span>
                                <div>
                                    No se pudieron cargar los planes de estudio; las submaterias se muestran sin
                                    agrupar.
                                </div>
                            </div>
                        )}

                        {firstLoad ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando materias..." />
                            </div>
                        ) : error ? (
                            <div className="alert alert-error">
                                <span className="iconify lucide--alert-circle size-6"></span>
                                <div>{error}</div>
                            </div>
                        ) : (
                            <>
                                <div className="overflow-x-auto">
                                    <table className="table-zebra table w-full">
                                        <thead>
                                            <tr>
                                                <th>Clave</th>
                                                <th>Nombre</th>
                                                <th>Etiqueta</th>
                                                <th>Tipo</th>
                                                <th>Nivel</th>
                                                <th>Departamento</th>
                                                <th>Categoría</th>
                                                <th>Academia</th>
                                                <th>Facultad</th>
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {rows.length === 0 ? (
                                                <tr>
                                                    <td colSpan={10} className="text-base-content/60 py-12 text-center">
                                                        {hasFilters
                                                            ? "No hay materias que coincidan con la búsqueda"
                                                            : "No hay materias registradas"}
                                                    </td>
                                                </tr>
                                            ) : (
                                                rows.map(({ subject, depth, childCount, expanded }) => (
                                                    <tr key={subject.subject_id}>
                                                        <td className="font-mono text-sm whitespace-nowrap">
                                                            <div
                                                                className="flex items-center gap-1"
                                                                style={{ paddingLeft: `${depth * 1.5}rem` }}>
                                                                {childCount > 0 ? (
                                                                    <button
                                                                        className="btn btn-ghost btn-xs btn-square"
                                                                        onClick={() => toggle(subject.subject_id)}
                                                                        title={expanded ? "Contraer" : "Expandir"}
                                                                        aria-expanded={expanded}>
                                                                        <span
                                                                            className={`iconify size-4 ${expanded ? "lucide--chevron-down" : "lucide--chevron-right"}`}></span>
                                                                    </button>
                                                                ) : (
                                                                    <span className="inline-block w-6"></span>
                                                                )}
                                                                {subject.subject_id}
                                                                {childCount > 0 && (
                                                                    <span
                                                                        className="badge badge-ghost badge-xs"
                                                                        title="Submaterias">
                                                                        {childCount}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="min-w-48">{subject.subject_name}</td>
                                                        <td className="whitespace-nowrap">{subject.label || "—"}</td>
                                                        <td>
                                                            <span className="badge badge-ghost badge-sm whitespace-nowrap">
                                                                {subjectTypeLabel(subject.subject_type)}
                                                            </span>
                                                        </td>
                                                        <td className="whitespace-nowrap">
                                                            {stageLabel(subject.academic_stage_id)}
                                                        </td>
                                                        <td>{nameOf(departments, subject.department_id)}</td>
                                                        <td>{nameOf(categories, subject.category_id)}</td>
                                                        <td>{nameOf(academies, subject.academy_id)}</td>
                                                        <td>{nameOf(faculties, subject.faculty_id)}</td>
                                                        <td>
                                                            <div className="flex justify-end gap-1">
                                                                <Link
                                                                    href={`${BASE_PATH}/${encodeURIComponent(subject.subject_id)}`}
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Editar">
                                                                    <span className="iconify lucide--pencil size-4"></span>
                                                                </Link>
                                                                <button
                                                                    className="btn btn-ghost btn-xs text-error"
                                                                    title="Eliminar"
                                                                    onClick={() => setDeleteId(subject.subject_id)}>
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
                                    {totalCount} {totalCount === 1 ? "materia" : "materias"} principales · ordenadas por
                                    nivel y nombre; las submaterias aparecen debajo de su materia.
                                </p>
                                <Pagination
                                    page={page}
                                    totalPages={totalPages}
                                    pageSize={pageSize}
                                    loading={loading}
                                    onPageChange={setPage}
                                    onPageSizeChange={setPageSize}
                                />
                            </>
                        )}
                    </div>
                </div>
            </div>

            <DeleteConfirmationModal
                isOpen={deleteId !== null}
                onClose={() => setDeleteId(null)}
                onConfirm={handleDelete}
                title="Eliminar materia"
                message="¿Estás seguro de que deseas eliminar esta materia?"
                itemName={
                    subjectToDelete ? `${subjectToDelete.subject_id} — ${subjectToDelete.subject_name}` : undefined
                }
                loading={deleteLoading}
            />
        </>
    );
}
