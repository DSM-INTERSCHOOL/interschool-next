"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { BlockCourseRef, BlockLinkResult, BlockLinks } from "@/interfaces/IBlock";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getBlockLinks, setBlockLinks } from "@/services/block.service";

import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert } from "../components/FormFields";
import { blockLinksPath, groupCoursesPath } from "../groups/constants";

const NONE = "";

const courseLabel = (course: BlockCourseRef) => `${course.name} · ${course.group_id}`;

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface BlockLinksPageProps {
    courseId: string;
}

// The block each student of a course takes: the block's grades become the
// student's grades in the course. For a block, the course each of its
// students takes it for (read only: they are linked from that course).
export default function BlockLinksPage({ courseId }: BlockLinksPageProps) {
    const [data, setData] = useState<BlockLinks | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [draft, setDraft] = useState<Map<string, string>>(new Map());
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState("");
    const [onlyMissing, setOnlyMissing] = useState(false);
    const [bulkBlock, setBulkBlock] = useState(NONE);
    const [saving, setSaving] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [results, setResults] = useState<Map<string, BlockLinkResult>>(new Map());
    const [message, setMessage] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const { schoolId } = getOrgConfig();
            const links = await getBlockLinks({ schoolId, courseId });
            setData(links);
            setDraft(new Map(links.students.map((student) => [student.person_id, student.course?.course_id ?? NONE])));
            setSelected(new Set());
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al consultar los bloques del curso"));
        } finally {
            setLoading(false);
        }
    }, [courseId]);

    useEffect(() => {
        load();
    }, [load]);

    const saved = useMemo(
        () => new Map((data?.students ?? []).map((student) => [student.person_id, student.course?.course_id ?? NONE])),
        [data],
    );
    const changes = useMemo(
        () =>
            [...draft.entries()]
                .filter(([personId, blockId]) => saved.get(personId) !== blockId)
                .map(([personId, blockId]) => ({ person_id: personId, block_course_id: blockId || null })),
        [draft, saved],
    );
    // Changes that drop a block the student had: the course's grades of the
    // student that came from it are deleted (and made again from the new one).
    const replacing = changes.filter((change) => saved.get(change.person_id));

    const blockOptions = useMemo(
        () => (data?.blocks ?? []).map(({ course }) => ({ value: course.course_id, label: courseLabel(course) })),
        [data],
    );
    // Students per block as they would be after saving.
    const draftCounts = useMemo(() => {
        const counts = new Map<string, number>();
        draft.forEach((blockId) => blockId && counts.set(blockId, (counts.get(blockId) ?? 0) + 1));
        return counts;
    }, [draft]);

    const students = data?.students ?? [];
    const visible = useMemo(() => {
        const term = normalize(search.trim());
        return students.filter(
            (student) =>
                (!term || normalize(student.name).includes(term) || student.person_id.includes(term)) &&
                (!onlyMissing || !draft.get(student.person_id)),
        );
    }, [students, search, onlyMissing, draft]);
    const missing = students.filter((student) => !draft.get(student.person_id)).length;
    const allVisibleSelected = visible.length > 0 && visible.every((student) => selected.has(student.person_id));

    const setBlock = (personIds: string[], blockId: string) =>
        setDraft((previous) => {
            const next = new Map(previous);
            personIds.forEach((personId) => next.set(personId, blockId));
            return next;
        });

    const toggle = (personId: string) =>
        setSelected((previous) => {
            const next = new Set(previous);
            if (next.has(personId)) next.delete(personId);
            else next.add(personId);
            return next;
        });

    const toggleVisible = () =>
        setSelected((previous) => {
            const next = new Set(previous);
            visible.forEach((student) =>
                allVisibleSelected ? next.delete(student.person_id) : next.add(student.person_id),
            );
            return next;
        });

    const save = async () => {
        setConfirming(false);
        setSaving(true);
        setError(null);
        setMessage(null);
        try {
            const { schoolId } = getOrgConfig();
            const answer = await setBlockLinks({ schoolId, courseId, changes });
            const failed = answer.filter((result) => result.status === "error");
            const done = answer.length - failed.length;
            const copied = answer.reduce((total, result) => total + result.copied_grades, 0);
            setResults(new Map(failed.map((result) => [result.person_id, result])));
            setMessage(
                done
                    ? `${done} ${done === 1 ? "alumno actualizado" : "alumnos actualizados"}` +
                          (copied ? ` · ${copied} calificaciones copiadas de sus bloques` : "")
                    : null,
            );
            if (failed.length) setError(`${failed.length} no se pudieron cambiar: revisa los marcados en la lista.`);
            await load();
            // The bulk choice was for the rows just saved.
            setBulkBlock(NONE);
            // keep the failed ones as they were asked, to correct them
            if (failed.length)
                setDraft((previous) => {
                    const next = new Map(previous);
                    failed.forEach((result) => next.set(result.person_id, result.block_course_id ?? NONE));
                    return next;
                });
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al guardar los bloques"));
        } finally {
            setSaving(false);
        }
    };

    const course = data?.course;
    const backPath = course ? groupCoursesPath(course.group_id, course.academic_year_id) : null;

    return (
        <>
            <div>
                <h3 className="text-lg font-medium">
                    {data?.role === "BLOCK" ? "Alumnos del bloque" : "Bloques de los alumnos"}
                    {course && <span className="text-base-content/60 font-normal"> · {course.name}</span>}
                </h3>
                {course && (
                    <p className="text-base-content/70 text-sm">
                        Grupo {course.group_id} · Ciclo {course.academic_year_id}
                    </p>
                )}
            </div>
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <p className="text-base-content/70 max-w-3xl text-sm">
                                {data?.role === "BLOCK"
                                    ? "El profesor del bloque captura sus calificaciones; cada una pasa al curso que el alumno toma con este bloque. Los alumnos se ligan desde ese curso."
                                    : "Elige el bloque de cada alumno: se inscribe en él y las calificaciones del bloque pasan a este curso. Si cambias o quitas el bloque, las calificaciones del curso que venían del anterior se borran (las del bloque se conservan)."}
                            </p>
                            {backPath && (
                                <Link href={backPath} className="btn btn-ghost">
                                    <span className="iconify lucide--arrow-left size-4"></span>
                                    Regresar
                                </Link>
                            )}
                        </div>
                        {data?.role === "PARENT" && (
                            <div className="mt-2 flex flex-wrap gap-2">
                                {data.blocks.length === 0 ? (
                                    <span className="text-warning text-sm">
                                        No hay bloques en el ciclo y nivel del curso: crea materias de tipo Bloque.
                                    </span>
                                ) : (
                                    data.blocks.map(({ course: block }) => (
                                        <Link
                                            key={block.course_id}
                                            href={blockLinksPath(block.course_id)}
                                            className="badge badge-outline gap-1"
                                            title="Ver alumnos del bloque">
                                            {courseLabel(block)}
                                            <span className="text-base-content/60">
                                                · {draftCounts.get(block.course_id) ?? 0}
                                            </span>
                                        </Link>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <ErrorAlert message={error} />
                        {message && (
                            <div className="alert alert-success mb-4">
                                <span className="iconify lucide--check-circle size-6"></span>
                                <div>{message}</div>
                            </div>
                        )}

                        {loading && !data ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando alumnos..." />
                            </div>
                        ) : !data ? null : data.role === "BLOCK" ? (
                            <div className="overflow-x-auto">
                                <table className="table-zebra table">
                                    <thead>
                                        <tr>
                                            <th>Alumno</th>
                                            <th>Curso al que pasan sus calificaciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {students.length === 0 ? (
                                            <tr>
                                                <td colSpan={2} className="text-base-content/60 py-12 text-center">
                                                    El bloque no tiene alumnos
                                                </td>
                                            </tr>
                                        ) : (
                                            students.map((student) => (
                                                <tr key={student.person_id}>
                                                    <td>
                                                        {student.name}
                                                        <span className="text-base-content/50 ml-2 font-mono text-xs">
                                                            {student.person_id}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {student.course ? (
                                                            <Link
                                                                href={blockLinksPath(student.course.course_id)}
                                                                className="link link-hover">
                                                                {courseLabel(student.course)}
                                                            </Link>
                                                        ) : (
                                                            <span className="text-warning text-sm">
                                                                Sin curso: sus calificaciones no pasan a ningún curso
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <>
                                <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                                    <div className="flex flex-wrap items-end gap-2">
                                        <div className="flex flex-col gap-1">
                                            <span className="text-base-content/70 text-sm">Buscar</span>
                                            <label className="input input-sm flex w-64 items-center gap-2">
                                                <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                                                <input
                                                    type="text"
                                                    placeholder="Nombre o clave"
                                                    className="grow"
                                                    value={search}
                                                    onChange={(e) => setSearch(e.target.value)}
                                                />
                                            </label>
                                        </div>
                                        <label className="label h-8 cursor-pointer gap-2 text-sm">
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-sm"
                                                checked={onlyMissing}
                                                onChange={(e) => setOnlyMissing(e.target.checked)}
                                            />
                                            Solo sin bloque ({missing})
                                        </label>
                                    </div>
                                    <div className="flex flex-wrap items-end gap-2">
                                        <div className="flex flex-col gap-1">
                                            <span className="text-base-content/70 text-sm">
                                                Asignar a seleccionados ({selected.size})
                                            </span>
                                            <select
                                                className="select select-sm w-72"
                                                value={bulkBlock}
                                                onChange={(e) => setBulkBlock(e.target.value)}>
                                                <option value={NONE}>Sin bloque</option>
                                                {blockOptions.map((option) => (
                                                    <option key={option.value} value={option.value}>
                                                        {option.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <button
                                            className="btn btn-sm btn-outline"
                                            disabled={selected.size === 0}
                                            onClick={() => {
                                                setBlock([...selected], bulkBlock);
                                                setSelected(new Set());
                                            }}>
                                            Asignar
                                        </button>
                                    </div>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="table">
                                        <thead>
                                            <tr>
                                                <th className="w-10">
                                                    <input
                                                        type="checkbox"
                                                        className="checkbox checkbox-sm"
                                                        checked={allVisibleSelected}
                                                        onChange={toggleVisible}
                                                        aria-label="Seleccionar todos"
                                                    />
                                                </th>
                                                <th>Alumno</th>
                                                <th>Bloque</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {visible.length === 0 ? (
                                                <tr>
                                                    <td colSpan={3} className="text-base-content/60 py-12 text-center">
                                                        {students.length
                                                            ? "Ningún alumno coincide"
                                                            : "El curso no tiene alumnos inscritos"}
                                                    </td>
                                                </tr>
                                            ) : (
                                                visible.map((student) => {
                                                    const value = draft.get(student.person_id) ?? NONE;
                                                    const changed = saved.get(student.person_id) !== value;
                                                    const failed = results.get(student.person_id);
                                                    return (
                                                        <tr
                                                            key={student.person_id}
                                                            className={changed ? "bg-warning/10" : undefined}>
                                                            <td>
                                                                <input
                                                                    type="checkbox"
                                                                    className="checkbox checkbox-sm"
                                                                    checked={selected.has(student.person_id)}
                                                                    onChange={() => toggle(student.person_id)}
                                                                />
                                                            </td>
                                                            <td>
                                                                {student.name}
                                                                <span className="text-base-content/50 ml-2 font-mono text-xs">
                                                                    {student.person_id}
                                                                </span>
                                                            </td>
                                                            <td>
                                                                <select
                                                                    className={`select select-sm w-80 ${value ? "" : "text-base-content/50"}`}
                                                                    value={value}
                                                                    onChange={(e) =>
                                                                        setBlock([student.person_id], e.target.value)
                                                                    }>
                                                                    <option value={NONE}>Sin bloque</option>
                                                                    {blockOptions.map((option) => (
                                                                        <option key={option.value} value={option.value}>
                                                                            {option.label}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                                {failed?.message && (
                                                                    <div className="text-error mt-1 text-xs">
                                                                        {failed.message}
                                                                    </div>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                                    {changes.length > 0 && (
                                        <span className="text-base-content/70 mr-auto text-sm">
                                            {changes.length} {changes.length === 1 ? "cambio" : "cambios"} sin guardar
                                        </span>
                                    )}
                                    <button
                                        className="btn btn-ghost"
                                        disabled={!changes.length || saving}
                                        onClick={() => {
                                            setDraft(new Map(saved));
                                            setResults(new Map());
                                        }}>
                                        Descartar
                                    </button>
                                    <button
                                        className="btn btn-primary"
                                        disabled={!changes.length || saving}
                                        onClick={() => (replacing.length ? setConfirming(true) : save())}>
                                        {saving ? (
                                            <span className="loading loading-spinner loading-sm"></span>
                                        ) : (
                                            <span className="iconify lucide--save size-4"></span>
                                        )}
                                        Guardar cambios
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <ConfirmModal
                isOpen={confirming}
                title="Cambiar bloques"
                message={
                    <>
                        {replacing.length} {replacing.length === 1 ? "alumno cambia o deja" : "alumnos cambian o dejan"}{" "}
                        su bloque: se borran sus calificaciones en este curso que venían del bloque anterior y se copian
                        las del nuevo, si tiene. Las calificaciones capturadas en los bloques se conservan.
                    </>
                }
                confirmLabel="Guardar"
                loading={saving}
                onClose={() => setConfirming(false)}
                onConfirm={save}
            />
        </>
    );
}
