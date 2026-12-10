"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { BlockCourseRef, BlockLinkResult, StageBlockLinks, StageBlockRow } from "@/interfaces/IBlock";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getStageBlockLinks, setBlockLinks } from "@/services/block.service";

import { CampusField } from "../components/CampusField";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { GroupNarrowingFields } from "../components/GroupNarrowingFields";
import { blockLinksPath, groupCoursesPath } from "../groups/constants";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import {
    EMPTY_NARROWING,
    GroupNarrowing,
    NARROWING_DEPENDENTS,
    useAcademicYearOptions,
    useCoreGroups,
    useGroupNarrowing,
} from "../hooks/useCoreGroups";
import { BlockOption, BlockPicker } from "../student-blocks/components/BlockPicker";

const NONE = "";

const rowKey = (row: StageBlockRow) => `${row.course.course_id}|${row.person_id}`;

const blockLabel = (course: BlockCourseRef) => `${course.name} · ${course.group_id}`;

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const natural = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });

// As the filters go: group, subject (its position in the group), student.
const byFilters = (a: StageBlockRow, b: StageBlockRow) =>
    natural(a.course.group_id, b.course.group_id) ||
    (a.course.position ?? 0) - (b.course.position ?? 0) ||
    natural(a.course.name, b.course.name) ||
    natural(a.name, b.name);

// Bulk block assignment: the students of the subjects taken by blocks
// ("divisible") of a year and stage, narrowed by program, modality, grade,
// group and subject, each with the block whose grades become their grade in
// the subject. Blocks are picked per row or for the selected rows at once.
export default function BlockEnrollmentsPage() {
    const { years, defaultYear, error: yearsError } = useAcademicYearOptions();
    const campus = useCampusSelection();
    const { stages } = useAcademicOptions(campus.filter);
    const coreGroups = useCoreGroups();
    const [yearValue, setYearValue] = useState("");
    const [stageKey, setStageKey] = useState("");
    const [narrowing, setNarrowing] = useState<GroupNarrowing>(EMPTY_NARROWING);
    const [groupKey, setGroupKey] = useState("");
    const [subjectId, setSubjectId] = useState("");
    const [search, setSearch] = useState("");
    const [onlyMissing, setOnlyMissing] = useState(false);

    const [data, setData] = useState<StageBlockLinks | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [draft, setDraft] = useState<Map<string, string>>(new Map());
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [bulkBlock, setBulkBlock] = useState(NONE);
    const [saving, setSaving] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [failures, setFailures] = useState<Map<string, string>>(new Map());
    const [message, setMessage] = useState<string | null>(null);
    const [showBlocks, setShowBlocks] = useState(false);

    // Default to the most recent academic year.
    useEffect(() => {
        if (!yearValue && defaultYear) setYearValue(defaultYear);
    }, [yearValue, defaultYear]);

    const { programs, modalities, programYears, fromCatalog, gradeAsk, matchingGroups } = useGroupNarrowing(
        coreGroups,
        stageKey,
        narrowing,
        campus.filter,
    );

    const load = useCallback(async () => {
        if (!yearValue || !stageKey) {
            setData(null);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const links = await getStageBlockLinks({
                schoolId: getOrgConfig().schoolId,
                academicYearId: yearValue,
                academicStageId: stageKey,
            });
            setData(links);
            setDraft(new Map(links.rows.map((row) => [rowKey(row), row.block?.course_id ?? NONE])));
            setSelected(new Set());
        } catch (err) {
            setData(null);
            setError(getApiErrorMessage(err, "Error al consultar las inscripciones a bloques"));
        } finally {
            setLoading(false);
        }
    }, [yearValue, stageKey]);

    useEffect(() => {
        setFailures(new Map());
        setMessage(null);
        load();
    }, [load]);

    const changeStage = (value: string) => {
        setStageKey(value);
        setNarrowing(EMPTY_NARROWING);
        setGroupKey("");
        setSubjectId("");
    };

    const changeNarrowing = (field: keyof GroupNarrowing, value: string) => {
        setNarrowing((prev) => {
            const next = { ...prev, [field]: value };
            NARROWING_DEPENDENTS[field].forEach((dependent) => (next[dependent] = ""));
            return next;
        });
        setGroupKey("");
        setSubjectId("");
    };

    const rows = useMemo(() => [...(data?.rows ?? [])].sort(byFilters), [data]);

    // Program, modality and grade narrow the groups (of the core).
    const narrowed = useMemo(() => {
        if (!narrowing.programId && !narrowing.modalityId && !narrowing.programYearKey) return rows;
        const keys = new Set(matchingGroups.map((group) => group.academic_group_key));
        return rows.filter((row) => keys.has(row.course.group_id));
    }, [rows, narrowing, matchingGroups]);

    const groupOptions = useMemo(
        () =>
            [...new Set(narrowed.map((row) => row.course.group_id))]
                .sort(natural)
                .map((key) => ({ value: key, label: key })),
        [narrowed],
    );
    const inGroup = useMemo(
        () => (groupKey ? narrowed.filter((row) => row.course.group_id === groupKey) : narrowed),
        [narrowed, groupKey],
    );
    const subjectOptions = useMemo(() => {
        const names = new Map<string, string>();
        inGroup.forEach((row) => names.set(row.course.subject_id, row.course.name));
        return [...names.entries()]
            .sort((a, b) => natural(a[1], b[1]))
            .map(([value, name]) => ({ value, label: `${value} · ${name}` }));
    }, [inGroup]);

    const visible = useMemo(() => {
        const term = normalize(search.trim());
        return inGroup.filter(
            (row) =>
                (!subjectId || row.course.subject_id === subjectId) &&
                (!term || normalize(row.name).includes(term) || row.person_id.includes(term)) &&
                (!onlyMissing || !draft.get(rowKey(row))),
        );
    }, [inGroup, subjectId, search, onlyMissing, draft]);

    const saved = useMemo(() => new Map(rows.map((row) => [rowKey(row), row.block?.course_id ?? NONE])), [rows]);
    const byKey = useMemo(() => new Map(rows.map((row) => [rowKey(row), row])), [rows]);
    const changes = useMemo(
        () => [...draft.entries()].filter(([key, blockId]) => saved.get(key) !== blockId),
        [draft, saved],
    );
    // Changes that drop a block a student had: the subject's grades that came
    // from it are deleted.
    const replacing = changes.filter(([key]) => saved.get(key)).length;

    const blocks = useMemo(() => data?.blocks ?? [], [data]);
    const blockNames = useMemo(
        () => new Map(blocks.map(({ course }) => [course.course_id, blockLabel(course)])),
        [blocks],
    );
    // A block goes to one subject per student: the ones a student takes (as
    // drafted) for another subject can't be picked for this one.
    const usedBy = useMemo(() => {
        const used = new Map<string, Map<string, string>>();
        draft.forEach((blockId, key) => {
            const row = byKey.get(key);
            if (!blockId || !row) return;
            if (!used.has(row.person_id)) used.set(row.person_id, new Map());
            used.get(row.person_id)!.set(blockId, row.course.course_id);
        });
        return used;
    }, [draft, byKey]);

    const optionsFor = (row: StageBlockRow): BlockOption[] =>
        blocks.map(({ course, students }) => {
            const takenFor = usedBy.get(row.person_id)?.get(course.course_id);
            const other =
                takenFor && takenFor !== row.course.course_id ? byKey.get(`${takenFor}|${row.person_id}`) : null;
            return {
                value: course.course_id,
                label: blockLabel(course),
                detail: `${students} ${students === 1 ? "alumno" : "alumnos"}`,
                disabled: other ? `Ya lo toma para ${other.course.name}` : null,
            };
        });

    const counts = useMemo(() => {
        const result = new Map<string, number>();
        draft.forEach((blockId) => blockId && result.set(blockId, (result.get(blockId) ?? 0) + 1));
        return result;
    }, [draft]);

    const missing = visible.filter((row) => !draft.get(rowKey(row))).length;
    const allVisibleSelected = visible.length > 0 && visible.every((row) => selected.has(rowKey(row)));

    const setBlock = (keys: string[], blockId: string) =>
        setDraft((previous) => {
            const next = new Map(previous);
            keys.forEach((key) => next.set(key, blockId));
            return next;
        });

    const toggle = (key: string) =>
        setSelected((previous) => {
            const next = new Set(previous);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });

    const toggleVisible = () =>
        setSelected((previous) => {
            const next = new Set(previous);
            visible.forEach((row) => (allVisibleSelected ? next.delete(rowKey(row)) : next.add(rowKey(row))));
            return next;
        });

    // The changes of each subject go to its course together.
    const save = async () => {
        setConfirming(false);
        setSaving(true);
        setError(null);
        setMessage(null);
        const bySubject = new Map<string, { person_id: string; block_course_id: string | null }[]>();
        changes.forEach(([key, blockId]) => {
            const row = byKey.get(key)!;
            const list = bySubject.get(row.course.course_id) ?? [];
            list.push({ person_id: row.person_id, block_course_id: blockId || null });
            bySubject.set(row.course.course_id, list);
        });
        const failed = new Map<string, string>();
        let done = 0;
        let copied = 0;
        const { schoolId } = getOrgConfig();
        for (const [courseId, list] of bySubject) {
            try {
                const answer: BlockLinkResult[] = await setBlockLinks({ schoolId, courseId, changes: list });
                answer.forEach((result) => {
                    if (result.status === "error")
                        failed.set(`${courseId}|${result.person_id}`, result.message ?? "No se pudo cambiar");
                    else {
                        done += 1;
                        copied += result.copied_grades;
                    }
                });
            } catch (err) {
                const reason = getApiErrorMessage(err, "No se pudo guardar");
                list.forEach((change) => failed.set(`${courseId}|${change.person_id}`, reason));
            }
        }
        const asked = new Map(changes);
        setFailures(failed);
        setMessage(
            done
                ? `${done} ${done === 1 ? "inscripción actualizada" : "inscripciones actualizadas"}` +
                      (copied ? ` · ${copied} calificaciones copiadas de los bloques` : "")
                : null,
        );
        if (failed.size) setError(`${failed.size} no se pudieron cambiar: revisa las filas marcadas.`);
        await load();
        // The bulk choice was for the rows just saved.
        setBulkBlock(NONE);
        // The failed ones stay as asked, to correct them.
        if (failed.size)
            setDraft((previous) => {
                const next = new Map(previous);
                failed.forEach((_, key) => next.set(key, asked.get(key) ?? NONE));
                return next;
            });
        setSaving(false);
    };

    const ready = !!yearValue && !!stageKey;

    return (
        <>
            <PageTitle title="Inscripción Bloque Masiva" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-6">
                            <SelectField
                                label="Ciclo escolar"
                                value={yearValue}
                                options={years}
                                onChange={(value) => {
                                    setYearValue(value);
                                    setGroupKey("");
                                    setSubjectId("");
                                }}
                                placeholder="Selecciona un ciclo"
                                disabled={saving}
                            />
                            <CampusField campus={campus} onChange={() => changeStage("")} />
                            <SelectField
                                label="Nivel"
                                value={stageKey}
                                options={stages}
                                onChange={changeStage}
                                placeholder="Selecciona un nivel"
                                disabled={saving}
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
                                />
                            )}
                            {ready && (
                                <>
                                    <SelectField
                                        label="Grupo"
                                        value={groupKey}
                                        options={groupOptions}
                                        onChange={(value) => {
                                            setGroupKey(value);
                                            setSubjectId("");
                                        }}
                                        placeholder="Todos los grupos"
                                    />
                                    <div className="flex items-end gap-2">
                                        <SelectField
                                            label="Materia"
                                            value={subjectId}
                                            options={subjectOptions}
                                            onChange={setSubjectId}
                                            placeholder="Todas las materias"
                                            className="min-w-0 flex-1"
                                        />
                                        {data && blocks.length > 0 && (
                                            <button
                                                type="button"
                                                className="btn btn-outline btn-square shrink-0"
                                                onClick={() => setShowBlocks(true)}
                                                title={`${blocks.length} ${blocks.length === 1 ? "bloque encontrado" : "bloques encontrados"}: ver la lista`}
                                                aria-label="Ver los bloques">
                                                <span className="iconify lucide--blocks size-5"></span>
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                        <ErrorAlert message={yearsError ?? coreGroups.error} />
                        {!stageKey && (
                            <p className="text-base-content/60 mt-2 text-sm">
                                Elige el nivel para ver a sus alumnos inscritos en materias por bloques.
                            </p>
                        )}
                        {ready && data && blocks.length === 0 && (
                            <p className="text-warning mt-2 text-sm">
                                No hay bloques en el ciclo y nivel: crea materias de tipo Bloque.
                            </p>
                        )}
                    </div>
                </div>

                {ready && (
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
                            ) : !data ? null : (
                                <>
                                    <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                                        <div className="flex flex-wrap items-end gap-3">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-base-content/70 text-sm">Buscar alumno</span>
                                                <label className="input input-sm flex w-64 items-center gap-2">
                                                    <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                                                    <input
                                                        type="text"
                                                        placeholder="Nombre o folio"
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
                                            <span className="text-base-content/60 h-8 text-sm leading-8">
                                                {visible.length} de {rows.length}
                                            </span>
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
                                                    {blocks.map(({ course }) => (
                                                        <option key={course.course_id} value={course.course_id}>
                                                            {blockLabel(course)}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <button
                                                className="btn btn-sm btn-outline"
                                                disabled={selected.size === 0 || saving}
                                                onClick={() => {
                                                    setBlock([...selected], bulkBlock);
                                                    setSelected(new Set());
                                                }}>
                                                Asignar
                                            </button>
                                        </div>
                                    </div>

                                    <div className="rounded-box border-base-300 overflow-x-auto border">
                                        <table className="table">
                                            <thead className="bg-base-200">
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
                                                    <th>Grupo</th>
                                                    <th>Clave</th>
                                                    <th>Materia</th>
                                                    <th>Folio</th>
                                                    <th>Alumno</th>
                                                    <th>Bloque</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {visible.length === 0 ? (
                                                    <tr>
                                                        <td
                                                            colSpan={7}
                                                            className="text-base-content/60 py-12 text-center">
                                                            {rows.length
                                                                ? "Ninguna inscripción coincide con los filtros"
                                                                : "No hay alumnos en materias por bloques en este ciclo y nivel"}
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    visible.map((row) => {
                                                        const key = rowKey(row);
                                                        const value = draft.get(key) ?? NONE;
                                                        const changed = saved.get(key) !== value;
                                                        const failure = failures.get(key);
                                                        return (
                                                            <tr
                                                                key={key}
                                                                className={changed ? "bg-warning/10" : undefined}>
                                                                <td>
                                                                    <input
                                                                        type="checkbox"
                                                                        className="checkbox checkbox-sm"
                                                                        checked={selected.has(key)}
                                                                        onChange={() => toggle(key)}
                                                                    />
                                                                </td>
                                                                <td className="whitespace-nowrap">
                                                                    <Link
                                                                        href={groupCoursesPath(
                                                                            row.course.group_id,
                                                                            yearValue,
                                                                        )}
                                                                        className="link link-hover">
                                                                        {row.course.group_id}
                                                                    </Link>
                                                                </td>
                                                                <td className="font-mono text-sm whitespace-nowrap">
                                                                    {row.course.subject_id}
                                                                </td>
                                                                <td>
                                                                    <Link
                                                                        href={blockLinksPath(row.course.course_id)}
                                                                        className="link link-hover"
                                                                        title="Bloques de todos los alumnos de la materia">
                                                                        {row.course.name}
                                                                    </Link>
                                                                </td>
                                                                <td className="whitespace-nowrap">{row.person_id}</td>
                                                                <td>{row.name}</td>
                                                                <td className="min-w-72">
                                                                    {blocks.length > 0 ? (
                                                                        <BlockPicker
                                                                            options={optionsFor(row)}
                                                                            value={value}
                                                                            onChange={(blockId) =>
                                                                                setBlock([key], blockId)
                                                                            }
                                                                            disabled={saving}
                                                                        />
                                                                    ) : (
                                                                        "—"
                                                                    )}
                                                                    {changed && (
                                                                        <div className="text-base-content/60 mt-1 flex items-center gap-2 text-xs">
                                                                            <span>
                                                                                {saved.get(key)
                                                                                    ? `Antes: ${blockNames.get(saved.get(key)!) ?? saved.get(key)}`
                                                                                    : "Antes: sin bloque"}
                                                                            </span>
                                                                            {value && (
                                                                                <button
                                                                                    className="link link-hover"
                                                                                    onClick={() =>
                                                                                        setBlock([key], NONE)
                                                                                    }>
                                                                                    Quitar
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                    {!changed && value && (
                                                                        <button
                                                                            className="link link-hover text-base-content/60 mt-1 text-xs"
                                                                            onClick={() => setBlock([key], NONE)}>
                                                                            Quitar bloque
                                                                        </button>
                                                                    )}
                                                                    {failure && (
                                                                        <div className="text-error mt-1 text-xs">
                                                                            {failure}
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
                                                {changes.length} {changes.length === 1 ? "cambio" : "cambios"} sin
                                                guardar
                                            </span>
                                        )}
                                        <button
                                            className="btn btn-ghost"
                                            disabled={!changes.length || saving}
                                            onClick={() => {
                                                setDraft(new Map(saved));
                                                setFailures(new Map());
                                            }}>
                                            Descartar
                                        </button>
                                        <button
                                            className="btn btn-primary"
                                            disabled={!changes.length || saving}
                                            onClick={() => (replacing ? setConfirming(true) : save())}>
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
                )}
            </div>

            {showBlocks && (
                <div className="modal modal-open">
                    <div className="modal-box max-w-2xl">
                        <h3 className="text-lg font-bold">
                            Bloques del ciclo {yearValue} ·{" "}
                            {stages.find((stage) => stage.value === stageKey)?.label ?? stageKey}
                        </h3>
                        <div className="mt-4 max-h-[60vh] overflow-y-auto">
                            <table className="table-zebra table-sm table">
                                <thead>
                                    <tr>
                                        <th>Bloque</th>
                                        <th>Grupo</th>
                                        <th>Clave</th>
                                        <th className="text-center">Alumnos</th>
                                        <th className="text-center" title="Con los cambios sin guardar">
                                            Al guardar
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {blocks.map(({ course, students }) => (
                                        <tr key={course.course_id}>
                                            <td>
                                                <Link
                                                    href={blockLinksPath(course.course_id)}
                                                    className="link link-hover"
                                                    title="Ver alumnos del bloque">
                                                    {course.name}
                                                </Link>
                                            </td>
                                            <td className="whitespace-nowrap">{course.group_id}</td>
                                            <td className="font-mono text-xs whitespace-nowrap">{course.subject_id}</td>
                                            <td className="text-center">{students}</td>
                                            <td className="text-center">{counts.get(course.course_id) ?? 0}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="modal-action">
                            <button className="btn" onClick={() => setShowBlocks(false)}>
                                Cerrar
                            </button>
                        </div>
                    </div>
                    <div className="modal-backdrop" onClick={() => setShowBlocks(false)}></div>
                </div>
            )}

            <ConfirmModal
                isOpen={confirming}
                title="Cambiar bloques"
                message={
                    <>
                        {replacing} {replacing === 1 ? "inscripción cambia o deja" : "inscripciones cambian o dejan"} su
                        bloque: se borran las calificaciones de la materia que venían del bloque anterior y se copian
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
