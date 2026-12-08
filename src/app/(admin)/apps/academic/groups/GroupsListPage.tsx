"use client";

import { useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { IAcademicGroup } from "@/interfaces/IAcademicGroup";
import { getApiErrorMessage } from "@/lib/apiError";
import { deleteAcademicGroup } from "@/services/academic-group.service";

import { CampusField } from "../components/CampusField";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert } from "../components/FormFields";
import { GroupNarrowingFields } from "../components/GroupNarrowingFields";
import { ToolbarSelect } from "../components/ToolbarSelect";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import {
    EMPTY_NARROWING,
    GroupNarrowing,
    NARROWING_DEPENDENTS,
    useCoreGroups,
    useGroupNarrowing,
} from "../hooks/useCoreGroups";
import { GroupFormModal } from "./components/GroupFormModal";
import { groupCoursesPath, groupEnrollmentsPath } from "./constants";

const SHIFT_LABELS: Record<string, string> = { MAT: "Matutino", VES: "Vespertino" };

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Group catalog (core): list, create, edit and delete groups, with links to
// each group's courses and enrollments (course-graph). The core may have the
// same key in several stages or grades, so rows are per core id.
export default function GroupsListPage() {
    const campus = useCampusSelection();
    const { stages } = useAcademicOptions(campus.filter);
    const coreGroups = useCoreGroups();
    const [stageKey, setStageKey] = useState("");
    const [narrowing, setNarrowing] = useState<GroupNarrowing>(EMPTY_NARROWING);
    const [search, setSearch] = useState("");
    // undefined = closed, null = new group
    const [editing, setEditing] = useState<IAcademicGroup | null | undefined>(undefined);
    const [deleting, setDeleting] = useState<IAcademicGroup | null>(null);
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const { programs, modalities, programYears, fromCatalog, gradeAsk, matchingGroups } = useGroupNarrowing(
        coreGroups,
        stageKey,
        narrowing,
        campus.filter,
    );

    const handleSaved = async (text: string) => {
        setEditing(undefined);
        setActionError(null);
        await coreGroups.reload();
        setMessage(text);
    };

    const handleDelete = async () => {
        if (!deleting) return;
        try {
            setDeleteBusy(true);
            setMessage(null);
            setActionError(null);
            await deleteAcademicGroup(deleting.id);
            const text = `Grupo ${deleting.academic_group_key} eliminado`;
            setDeleting(null);
            await coreGroups.reload();
            setMessage(text);
        } catch (err) {
            setDeleting(null);
            setActionError(getApiErrorMessage(err, "Error al eliminar el grupo"));
        } finally {
            setDeleteBusy(false);
        }
    };

    const changeStage = (value: string) => {
        setStageKey(value);
        setNarrowing(EMPTY_NARROWING);
    };

    const changeNarrowing = (field: keyof GroupNarrowing, value: string) =>
        setNarrowing((prev) => {
            const next = { ...prev, [field]: value };
            NARROWING_DEPENDENTS[field].forEach((dependent) => (next[dependent] = ""));
            return next;
        });

    const visibleGroups = useMemo(() => {
        const term = normalize(search.trim());
        if (!term) return matchingGroups;
        return matchingGroups.filter((group) =>
            normalize(`${group.academic_group_key} ${group.label ?? ""}`).includes(term),
        );
    }, [matchingGroups, search]);

    return (
        <>
            <PageTitle title="Grupos" />
            <div className="mt-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        {/* the search with "new" above; the filters on the next row */}
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
                            <label className="input input-sm flex w-full items-center gap-2 sm:w-96">
                                <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                                <input
                                    type="text"
                                    placeholder="Buscar por clave o etiqueta"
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
                            <button
                                className="btn btn-primary"
                                onClick={() => {
                                    setMessage(null);
                                    setEditing(null);
                                }}>
                                <span className="iconify lucide--plus size-5"></span>
                                Nuevo grupo
                            </button>
                        </div>
                        <div className="mb-4 flex flex-wrap items-end gap-2">
                            <CampusField campus={campus} compact onChange={() => changeStage("")} />
                            <ToolbarSelect
                                label="Nivel"
                                value={stageKey}
                                options={stages}
                                onChange={changeStage}
                                placeholder="Todos los niveles"
                            />
                            {stageKey && (
                                <GroupNarrowingFields
                                    values={narrowing}
                                    programs={programs}
                                    modalities={modalities}
                                    programYears={programYears}
                                    onChange={changeNarrowing}
                                    fromCatalog={fromCatalog}
                                    gradeAsk={gradeAsk}
                                    compact
                                />
                            )}
                        </div>

                        <ErrorAlert message={coreGroups.error} />
                        <ErrorAlert message={actionError} />
                        {message && (
                            <div className="alert alert-success mb-4">
                                <span className="iconify lucide--check-circle size-6"></span>
                                <div>{message}</div>
                            </div>
                        )}

                        {coreGroups.loading ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando grupos..." />
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="table-zebra table w-full">
                                    <thead>
                                        <tr>
                                            <th>Clave</th>
                                            <th>Etiqueta</th>
                                            <th>Nivel</th>
                                            <th>Programa</th>
                                            <th>Grado</th>
                                            <th>Turno</th>
                                            <th className="text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visibleGroups.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="text-base-content/60 py-12 text-center">
                                                    No hay grupos que coincidan con los filtros
                                                </td>
                                            </tr>
                                        ) : (
                                            visibleGroups.map((group) => {
                                                const programId = group.program_year?.academic_program_id;
                                                return (
                                                    <tr key={group.id}>
                                                        <td className="font-mono text-sm whitespace-nowrap">
                                                            <Link
                                                                href={groupCoursesPath(group.academic_group_key)}
                                                                className="link link-hover font-medium">
                                                                {group.academic_group_key}
                                                            </Link>
                                                        </td>
                                                        <td>{group.label || "—"}</td>
                                                        <td className="whitespace-nowrap">
                                                            {group.academic_stage?.description ?? "—"}
                                                        </td>
                                                        <td className="whitespace-nowrap">
                                                            {programId != null
                                                                ? (coreGroups.programNames.get(programId) ?? programId)
                                                                : "—"}
                                                        </td>
                                                        <td>
                                                            {group.program_year?.description ||
                                                                group.program_year?.program_year_key ||
                                                                "—"}
                                                        </td>
                                                        <td>
                                                            {SHIFT_LABELS[group.school_shift] ??
                                                                (group.school_shift || "—")}
                                                        </td>
                                                        <td>
                                                            <div className="flex justify-end gap-1">
                                                                <Link
                                                                    href={groupCoursesPath(group.academic_group_key)}
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Materias del grupo">
                                                                    <span className="iconify lucide--list-tree size-4"></span>
                                                                </Link>
                                                                <Link
                                                                    href={groupEnrollmentsPath({
                                                                        groupKey: group.academic_group_key,
                                                                        stageKey:
                                                                            group.academic_stage?.academic_stage_key,
                                                                    })}
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Inscripciones">
                                                                    <span className="iconify lucide--user-plus size-4"></span>
                                                                </Link>
                                                                <button
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Editar"
                                                                    onClick={() => {
                                                                        setMessage(null);
                                                                        setEditing(group);
                                                                    }}>
                                                                    <span className="iconify lucide--pencil size-4"></span>
                                                                </button>
                                                                <button
                                                                    className="btn btn-ghost btn-xs text-error"
                                                                    title="Eliminar"
                                                                    onClick={() => setDeleting(group)}>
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
                        )}
                        {!coreGroups.loading && (
                            <p className="text-base-content/60 mt-2 text-sm">{visibleGroups.length} grupos</p>
                        )}
                    </div>
                </div>
            </div>

            <GroupFormModal
                isOpen={editing !== undefined}
                group={editing ?? null}
                programNames={coreGroups.programNames}
                modalityNames={coreGroups.modalityNames}
                onClose={() => setEditing(undefined)}
                onSaved={handleSaved}
            />

            <ConfirmModal
                isOpen={!!deleting}
                title="Eliminar grupo"
                message={
                    <>
                        ¿Eliminar el grupo <strong>{deleting?.academic_group_key}</strong>
                        {deleting?.academic_stage ? ` de ${deleting.academic_stage.description}` : ""}? Solo se puede
                        eliminar si no tiene alumnos inscritos. Sus materias en el sistema académico no se eliminan.
                    </>
                }
                loading={deleteBusy}
                onClose={() => setDeleting(null)}
                onConfirm={handleDelete}
            />
        </>
    );
}
