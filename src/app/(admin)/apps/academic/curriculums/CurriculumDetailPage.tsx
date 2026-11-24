"use client";

import { useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { CurriculumSubjectRead, CurriculumSubjectRelationData } from "@/interfaces/ICurriculumSubject";
import { getApiErrorMessage } from "@/lib/apiError";

import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert } from "../components/FormFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { AssociationModal } from "./components/AssociationModal";
import {
    ASSOCIATION_TYPE_OPTIONS,
    CURRICULUMS_PATH,
    CURRICULUM_SUBJECT_TYPE_OPTIONS,
    GRADE_ATTRIBUTES,
    RELATION_AGGREGATION_OPTIONS,
    curriculumPath,
    optionLabel,
    statusBadgeClass,
} from "./constants";
import { AssociationTarget, TreeRow, useCurriculumDetail } from "./hooks";

interface CurriculumDetailPageProps {
    curriculumId: string;
}

type PendingAction =
    | { kind: "delete"; row: TreeRow }
    | { kind: "disassociate"; row: TreeRow & { parent: CurriculumSubjectRead } };

const attributeLabel = (key: string) => GRADE_ATTRIBUTES.find((attribute) => attribute.key === key)?.label ?? key;

const relationSummary = (relation: CurriculumSubjectRelationData) =>
    relation.grade_attributes
        .map((attribute, i) => {
            const aggregation = relation.aggregation_types[i];
            const weight = aggregation === "WEIGHT" ? ` ${relation.weights[i]}` : "";
            return `${attributeLabel(attribute)}: ${optionLabel(RELATION_AGGREGATION_OPTIONS, aggregation)}${weight}`;
        })
        .join(" · ");

export default function CurriculumDetailPage({ curriculumId }: CurriculumDetailPageProps) {
    const {
        curriculum,
        nodes,
        rows,
        rootCount,
        programYears,
        search,
        setSearch,
        programYear,
        setProgramYear,
        hasFilters,
        toggle,
        expandAll,
        collapseAll,
        loading,
        error,
        reload,
        removeSubject,
        disassociate,
    } = useCurriculumDetail(curriculumId);
    const { stageLabel, programLabel } = useAcademicOptions();
    const [associationTarget, setAssociationTarget] = useState<AssociationTarget | null>(null);
    const [pending, setPending] = useState<PendingAction | null>(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const subjectsBase = `${curriculumPath(curriculumId)}/subjects`;

    const runPending = async (propagate: boolean) => {
        if (!pending) return;
        const { node } = pending.row;
        try {
            setActionLoading(true);
            setActionError(null);
            if (pending.kind === "delete") await removeSubject(node.subject_id, propagate);
            else await disassociate(pending.row.parent.subject_id, node.subject_id, propagate);
        } catch (err) {
            setActionError(
                getApiErrorMessage(
                    err,
                    pending.kind === "delete" ? "Error al eliminar la materia" : "Error al desasociar la materia",
                ),
            );
        } finally {
            setActionLoading(false);
            setPending(null);
        }
    };

    if (loading && !curriculum) {
        return (
            <>
                <PageTitle title="Plan de estudios" />
                <div className="flex justify-center py-16">
                    <LoadingSpinner message="Cargando plan de estudios..." />
                </div>
            </>
        );
    }

    if (!curriculum) {
        return (
            <>
                <PageTitle title="Plan de estudios" />
                <div className="mt-6">
                    <ErrorAlert message={error ?? "No se encontró el plan de estudios"} />
                    <Link href={CURRICULUMS_PATH} className="btn btn-ghost">
                        <span className="iconify lucide--arrow-left size-4"></span>
                        Volver a planes de estudio
                    </Link>
                </div>
            </>
        );
    }

    return (
        <>
            <PageTitle title={curriculum.curriculum_name} />

            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="grid grow grid-cols-2 gap-x-8 gap-y-3 text-sm md:grid-cols-3 lg:grid-cols-6">
                                <div>
                                    <div className="text-base-content/60 text-xs">Clave</div>
                                    <div className="font-mono">{curriculum.curriculum_id}</div>
                                </div>
                                <div>
                                    <div className="text-base-content/60 text-xs">Nivel</div>
                                    <div>{stageLabel(curriculum.academic_stage_id)}</div>
                                </div>
                                <div>
                                    <div className="text-base-content/60 text-xs">Programa</div>
                                    <div>{programLabel(curriculum.academic_program_id)}</div>
                                </div>
                                <div>
                                    <div className="text-base-content/60 text-xs">Calificaciones</div>
                                    <div title="Mínima / aprobatoria / máxima">
                                        {curriculum.min_grade} / {curriculum.min_passed_grade} / {curriculum.max_grade}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-base-content/60 text-xs">Vigencia</div>
                                    <div>{curriculum.effective_date?.slice(0, 10) || "—"}</div>
                                </div>
                                <div>
                                    <div className="text-base-content/60 text-xs">Estado</div>
                                    <span className={`badge badge-sm ${statusBadgeClass(curriculum.status)}`}>
                                        {curriculum.status || "—"}
                                    </span>
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <Link href={CURRICULUMS_PATH} className="btn btn-ghost btn-sm">
                                    <span className="iconify lucide--arrow-left size-4"></span>
                                    Volver
                                </Link>
                                <Link href={`${curriculumPath(curriculumId)}/edit`} className="btn btn-outline btn-sm">
                                    <span className="iconify lucide--pencil size-4"></span>
                                    Editar plan
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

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
                                <select
                                    className="select select-sm w-full sm:w-40"
                                    value={programYear}
                                    onChange={(e) => setProgramYear(e.target.value)}
                                    aria-label="Filtrar por grado">
                                    <option value="">Todos los grados</option>
                                    {programYears.map((year) => (
                                        <option key={year} value={year}>
                                            Grado {year}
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
                            <Link href={`${subjectsBase}/create`} className="btn btn-primary">
                                <span className="iconify lucide--plus size-5"></span>
                                Agregar Materia
                            </Link>
                        </div>

                        <ErrorAlert message={actionError} />
                        <ErrorAlert message={error} />

                        <p className="text-base-content/60 mb-2 text-xs">
                            {rootCount} materias principales · {nodes.length} en total
                            {loading && <span className="loading loading-spinner loading-xs ml-2 align-middle"></span>}
                        </p>

                        <div className="overflow-x-auto">
                            <table className="table-sm table w-full">
                                <thead>
                                    <tr>
                                        <th>Materia</th>
                                        <th>Tipo</th>
                                        <th className="text-center">Grado</th>
                                        <th className="text-center">Sec.</th>
                                        <th className="text-center">Créditos</th>
                                        <th>Agregación</th>
                                        <th className="text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="text-base-content/60 py-12 text-center">
                                                {hasFilters
                                                    ? "No hay materias que coincidan con la búsqueda"
                                                    : "El plan de estudios no tiene materias"}
                                            </td>
                                        </tr>
                                    ) : (
                                        rows.map((row) => {
                                            const { node, depth, parent, relation, hasChildren, expanded } = row;
                                            return (
                                                <tr key={`${parent?.subject_id ?? "root"}-${node.subject_id}`}>
                                                    <td className="min-w-72">
                                                        <div
                                                            className="flex items-start gap-1"
                                                            style={{ paddingLeft: `${depth * 1.5}rem` }}>
                                                            {hasChildren ? (
                                                                <button
                                                                    className="btn btn-ghost btn-xs btn-square shrink-0"
                                                                    onClick={() => toggle(node.subject_id)}
                                                                    aria-label={expanded ? "Contraer" : "Expandir"}>
                                                                    <span
                                                                        className={`iconify size-4 ${expanded ? "lucide--chevron-down" : "lucide--chevron-right"}`}></span>
                                                                </button>
                                                            ) : (
                                                                <span className="inline-block w-6 shrink-0"></span>
                                                            )}
                                                            <div>
                                                                <div>
                                                                    <span className="text-base-content/60 mr-2 font-mono text-xs">
                                                                        {node.subject_id}
                                                                    </span>
                                                                    {node.subject_name}
                                                                    {node.label && (
                                                                        <span className="badge badge-ghost badge-xs ml-2">
                                                                            {node.label}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {relation && (
                                                                    <div className="text-base-content/60 text-xs">
                                                                        {optionLabel(
                                                                            ASSOCIATION_TYPE_OPTIONS,
                                                                            relation.association_type,
                                                                        )}{" "}
                                                                        · {relationSummary(relation)}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="whitespace-nowrap">
                                                        {optionLabel(
                                                            CURRICULUM_SUBJECT_TYPE_OPTIONS,
                                                            node.curriculum_subject_type,
                                                        )}
                                                    </td>
                                                    <td className="text-center">{node.program_year_id}</td>
                                                    <td className="text-center">{node.sequence}</td>
                                                    <td className="text-center">{node.credits}</td>
                                                    <td className="whitespace-nowrap">{node.aggregation_type}</td>
                                                    <td>
                                                        <div className="flex justify-end gap-1">
                                                            <button
                                                                className="btn btn-ghost btn-xs"
                                                                title="Agregar sub-materia"
                                                                onClick={() =>
                                                                    setAssociationTarget({
                                                                        mode: "create",
                                                                        parent: node,
                                                                    })
                                                                }>
                                                                <span className="iconify lucide--git-branch-plus size-4"></span>
                                                            </button>
                                                            <Link
                                                                href={`${subjectsBase}/${encodeURIComponent(node.subject_id)}`}
                                                                className="btn btn-ghost btn-xs"
                                                                title="Editar">
                                                                <span className="iconify lucide--pencil size-4"></span>
                                                            </Link>
                                                            {parent && relation && (
                                                                <>
                                                                    <button
                                                                        className="btn btn-ghost btn-xs"
                                                                        title="Editar asociación"
                                                                        onClick={() =>
                                                                            setAssociationTarget({
                                                                                mode: "edit",
                                                                                parent,
                                                                                child: node,
                                                                                relation,
                                                                            })
                                                                        }>
                                                                        <span className="iconify lucide--link size-4"></span>
                                                                    </button>
                                                                    <button
                                                                        className="btn btn-ghost btn-xs text-warning"
                                                                        title="Desasociar"
                                                                        onClick={() =>
                                                                            setPending({
                                                                                kind: "disassociate",
                                                                                row: { ...row, parent },
                                                                            })
                                                                        }>
                                                                        <span className="iconify lucide--unlink size-4"></span>
                                                                    </button>
                                                                </>
                                                            )}
                                                            <button
                                                                className="btn btn-ghost btn-xs text-error"
                                                                title="Eliminar del plan"
                                                                onClick={() => setPending({ kind: "delete", row })}>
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
                    </div>
                </div>
            </div>

            <AssociationModal
                target={associationTarget}
                curriculumId={curriculumId}
                academicStageId={curriculum.academic_stage_id}
                nodes={nodes}
                onClose={() => setAssociationTarget(null)}
                onSaved={() => {
                    setAssociationTarget(null);
                    reload();
                }}
            />

            <ConfirmModal
                isOpen={pending !== null}
                title={pending?.kind === "disassociate" ? "Desasociar materia" : "Eliminar materia del plan"}
                message={
                    pending && (
                        <>
                            {pending.kind === "disassociate" ? (
                                <>
                                    ¿Quitar <strong>{pending.row.node.subject_name}</strong> de{" "}
                                    <strong>{pending.row.parent.subject_name}</strong>? La materia sigue en el plan.
                                </>
                            ) : (
                                <>
                                    ¿Eliminar <strong>{pending.row.node.subject_name}</strong> del plan de estudios? La
                                    materia del catálogo no se elimina.
                                </>
                            )}
                        </>
                    )
                }
                confirmLabel={pending?.kind === "disassociate" ? "Desasociar" : "Eliminar"}
                optionLabel={
                    pending?.row.hasChildren
                        ? pending.kind === "delete"
                            ? "Eliminar también sus sub-materias"
                            : "Desasociar también sus sub-materias"
                        : undefined
                }
                loading={actionLoading}
                onClose={() => setPending(null)}
                onConfirm={runPending}
            />
        </>
    );
}
