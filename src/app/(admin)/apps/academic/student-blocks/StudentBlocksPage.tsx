"use client";

import { useCallback, useEffect, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { BlockCourseRef, StudentBlockCourse, StudentBlockLinks } from "@/interfaces/IBlock";
import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getStudentBlockLinks, setBlockLinks } from "@/services/block.service";

import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { blockLinksPath, groupCoursesPath } from "../groups/constants";
import { useAcademicYearOptions } from "../hooks/useCoreGroups";
import { studentFullName } from "../lib/enrollmentSync";
import { StudentGroupEnrollment } from "../student-enrollments/components/StudentGroupEnrollment";
import { StudentSearchField } from "../student-enrollments/components/StudentSearchField";
import { BlockOption, BlockPicker } from "./components/BlockPicker";

const NONE = "";

const courseLabel = (course: BlockCourseRef) => `${course.name} · ${course.group_id}`;

interface PendingChange {
    row: StudentBlockCourse;
    blockId: string;
}

// The blocks of a student: for each course of the year the student takes by
// blocks (marked "por bloques"), the block whose grades become the student's
// grades in it. Pick, change or remove the block of each course.
export default function StudentBlocksPage() {
    const { years, defaultYear, error: yearsError } = useAcademicYearOptions();
    const [yearValue, setYearValue] = useState("");
    const [student, setStudent] = useState<CoreStudentResult | null>(null);
    const [data, setData] = useState<StudentBlockLinks | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [drafts, setDrafts] = useState<Map<string, string>>(new Map());
    const [rowErrors, setRowErrors] = useState<Map<string, string>>(new Map());
    const [savingId, setSavingId] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<PendingChange | null>(null);

    // Default to the most recent academic year.
    useEffect(() => {
        if (!yearValue && defaultYear) setYearValue(defaultYear);
    }, [yearValue, defaultYear]);

    const personId = student?.person_internal_id ?? "";
    const coreYearId = years.find((option) => option.value === yearValue)?.id;
    const coreStudentId = student?.id;

    const load = useCallback(async () => {
        if (!personId || !yearValue) {
            setData(null);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const { schoolId } = getOrgConfig();
            setData(await getStudentBlockLinks({ schoolId, personId, academicYearId: yearValue }));
        } catch (err) {
            setData(null);
            setError(getApiErrorMessage(err, "Error al consultar los bloques del alumno"));
        } finally {
            setLoading(false);
        }
    }, [personId, yearValue]);

    useEffect(() => {
        setDrafts(new Map());
        setRowErrors(new Map());
        setMessage(null);
        load();
    }, [load]);

    const savedBlock = (row: StudentBlockCourse) => row.block?.course_id ?? NONE;
    const draftBlock = (row: StudentBlockCourse) => drafts.get(row.course.course_id) ?? savedBlock(row);

    const setDraft = (courseId: string, blockId: string | null) =>
        setDrafts((previous) => {
            const next = new Map(previous);
            if (blockId === null) next.delete(courseId);
            else next.set(courseId, blockId);
            return next;
        });

    // A block goes to one course per student: those the student already takes
    // for another course can't be picked.
    const optionsFor = (row: StudentBlockCourse): BlockOption[] => {
        const usedBy = new Map(
            (data?.courses ?? [])
                .filter((other) => other.block && other.course.course_id !== row.course.course_id)
                .map((other) => [other.block!.course_id, other.course.name]),
        );
        return row.blocks.map(({ course, students }) => ({
            value: course.course_id,
            label: courseLabel(course),
            detail: `${students} ${students === 1 ? "alumno" : "alumnos"}`,
            disabled: usedBy.has(course.course_id) ? `Ya lo toma para ${usedBy.get(course.course_id)}` : null,
        }));
    };

    const save = async ({ row, blockId }: PendingChange) => {
        setConfirming(null);
        const courseId = row.course.course_id;
        setSavingId(courseId);
        setMessage(null);
        setRowErrors((previous) => {
            const next = new Map(previous);
            next.delete(courseId);
            return next;
        });
        try {
            const { schoolId } = getOrgConfig();
            const [result] = await setBlockLinks({
                schoolId,
                courseId,
                changes: [{ person_id: personId, block_course_id: blockId || null }],
            });
            if (result?.status === "error") {
                setRowErrors((previous) => new Map(previous).set(courseId, result.message ?? "No se pudo cambiar"));
                return;
            }
            setDraft(courseId, null);
            setMessage(
                blockId
                    ? `${row.course.name}: bloque asignado` +
                          (result?.copied_grades ? ` · ${result.copied_grades} calificaciones copiadas` : "")
                    : `${row.course.name}: se quitó el bloque` +
                          (result?.deleted_grades ? ` · ${result.deleted_grades} calificaciones borradas` : ""),
            );
            await load();
        } catch (err) {
            setRowErrors((previous) =>
                new Map(previous).set(courseId, getApiErrorMessage(err, "Error al guardar el bloque")),
            );
        } finally {
            setSavingId(null);
        }
    };

    // Dropping a block the student had deletes the course's grades that came
    // from it: ask first.
    const request = (change: PendingChange) => (savedBlock(change.row) ? setConfirming(change) : save(change));

    const ready = !!student && !!yearValue;
    const courses = data?.courses ?? [];
    const confirmFrom = confirming?.row.block;
    const confirmTo = confirming?.row.blocks.find(({ course }) => course.course_id === confirming.blockId)?.course;

    return (
        <>
            <PageTitle title="Inscripción Bloque Alumno" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <SelectField
                                label="Ciclo escolar"
                                value={yearValue}
                                options={years}
                                onChange={setYearValue}
                                placeholder="Selecciona un ciclo"
                                disabled={!!savingId}
                            />
                            <StudentSearchField student={student} onSelect={setStudent} className="md:col-span-2" />
                        </div>
                        <ErrorAlert message={yearsError} />
                        {ready && (
                            <StudentGroupEnrollment
                                coreYearId={coreYearId}
                                coreStudentId={coreStudentId}
                                yearValue={yearValue}
                                showContact={false}
                            />
                        )}
                        <p className="text-base-content/70 mt-2 text-sm">
                            Para cada materia por bloques del alumno, elige el bloque que toma: se inscribe en él y las
                            calificaciones del bloque pasan a la materia. Si cambias o quitas el bloque, las
                            calificaciones de la materia que venían del anterior se borran (las del bloque se
                            conservan).
                        </p>
                    </div>
                </div>

                {ready && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <h2 className="mb-2 text-lg font-semibold">
                                Materias por bloques
                                {data && <span className="text-base-content/60 ml-2">({courses.length})</span>}
                            </h2>

                            <ErrorAlert message={error} />
                            {message && (
                                <div className="alert alert-success mb-4">
                                    <span className="iconify lucide--check-circle size-6"></span>
                                    <div>{message}</div>
                                </div>
                            )}
                            {data && data.unlinked_blocks.length > 0 && (
                                <div className="alert alert-warning mb-4">
                                    <span className="iconify lucide--alert-triangle size-5"></span>
                                    <div>
                                        Inscrito en{" "}
                                        {data.unlinked_blocks.length === 1 ? "un bloque que" : "bloques que"} no{" "}
                                        {data.unlinked_blocks.length === 1 ? "pasa" : "pasan"} a ninguna materia:{" "}
                                        <strong>{data.unlinked_blocks.map(courseLabel).join(", ")}</strong>. Asígnalo a
                                        una materia abajo para que sus calificaciones cuenten.
                                    </div>
                                </div>
                            )}

                            {loading && !data ? (
                                <div className="flex justify-center py-12">
                                    <LoadingSpinner message="Cargando materias..." />
                                </div>
                            ) : !data ? null : courses.length === 0 ? (
                                <p className="text-base-content/60 py-12 text-center">
                                    El alumno no tiene materias por bloques en el ciclo {yearValue}.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="table">
                                        <thead>
                                            <tr>
                                                <th>Clave</th>
                                                <th>Materia</th>
                                                <th>Grupo</th>
                                                <th>Bloque</th>
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {courses.map((row) => {
                                                const courseId = row.course.course_id;
                                                const saved = savedBlock(row);
                                                const value = draftBlock(row);
                                                const changed = value !== saved;
                                                const saving = savingId === courseId;
                                                const rowError = rowErrors.get(courseId);
                                                return (
                                                    <tr
                                                        key={courseId}
                                                        className={changed ? "bg-warning/10" : undefined}>
                                                        <td className="font-mono text-sm whitespace-nowrap">
                                                            {row.course.subject_id}
                                                        </td>
                                                        <td className="font-medium">{row.course.name}</td>
                                                        <td>
                                                            <Link
                                                                href={groupCoursesPath(row.course.group_id, yearValue)}
                                                                className="link link-hover">
                                                                {row.course.group_id}
                                                            </Link>
                                                        </td>
                                                        <td className="min-w-72">
                                                            {row.blocks.length === 0 ? (
                                                                <span className="text-warning text-sm">
                                                                    No hay bloques en el ciclo y nivel de la materia
                                                                </span>
                                                            ) : (
                                                                <BlockPicker
                                                                    options={optionsFor(row)}
                                                                    value={value}
                                                                    onChange={(blockId) => setDraft(courseId, blockId)}
                                                                    disabled={!!savingId}
                                                                />
                                                            )}
                                                            {!changed && !saved && row.blocks.length > 0 && (
                                                                <div className="text-base-content/60 mt-1 text-xs">
                                                                    Sin bloque
                                                                </div>
                                                            )}
                                                            {changed && saved && (
                                                                <div className="text-base-content/60 mt-1 text-xs">
                                                                    Antes: {row.block && courseLabel(row.block)}
                                                                </div>
                                                            )}
                                                            {rowError && (
                                                                <div className="text-error mt-1 text-xs">
                                                                    {rowError}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <div className="flex items-center justify-end gap-1">
                                                                {changed ? (
                                                                    <>
                                                                        <button
                                                                            className="btn btn-primary btn-xs"
                                                                            disabled={!!savingId}
                                                                            onClick={() =>
                                                                                request({ row, blockId: value })
                                                                            }>
                                                                            {saving ? (
                                                                                <span className="loading loading-spinner loading-xs"></span>
                                                                            ) : (
                                                                                <span className="iconify lucide--save size-3.5"></span>
                                                                            )}
                                                                            Guardar
                                                                        </button>
                                                                        <button
                                                                            className="btn btn-ghost btn-xs"
                                                                            disabled={!!savingId}
                                                                            onClick={() => setDraft(courseId, null)}>
                                                                            Deshacer
                                                                        </button>
                                                                    </>
                                                                ) : (
                                                                    saved && (
                                                                        <button
                                                                            className="btn btn-ghost btn-xs text-error"
                                                                            title="Quitar el bloque"
                                                                            disabled={!!savingId}
                                                                            onClick={() =>
                                                                                request({ row, blockId: NONE })
                                                                            }>
                                                                            {saving ? (
                                                                                <span className="loading loading-spinner loading-xs"></span>
                                                                            ) : (
                                                                                <span className="iconify lucide--unlink size-4"></span>
                                                                            )}
                                                                            Quitar
                                                                        </button>
                                                                    )
                                                                )}
                                                                <Link
                                                                    href={blockLinksPath(courseId)}
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Bloques de todos los alumnos de la materia">
                                                                    <span className="iconify lucide--users size-4"></span>
                                                                </Link>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <ConfirmModal
                isOpen={!!confirming}
                title={confirming?.blockId ? "Cambiar bloque" : "Quitar bloque"}
                confirmLabel={confirming?.blockId ? "Cambiar" : "Quitar"}
                message={
                    <>
                        {confirming?.blockId ? (
                            <>
                                ¿Cambiar el bloque de <strong>{student && studentFullName(student)}</strong> en{" "}
                                <strong>{confirming?.row.course.name}</strong> de{" "}
                                <strong>{confirmFrom && courseLabel(confirmFrom)}</strong> a{" "}
                                <strong>{confirmTo && courseLabel(confirmTo)}</strong>?
                            </>
                        ) : (
                            <>
                                ¿Quitar el bloque <strong>{confirmFrom && courseLabel(confirmFrom)}</strong> de{" "}
                                <strong>{student && studentFullName(student)}</strong> en{" "}
                                <strong>{confirming?.row.course.name}</strong>? Se da de baja del bloque.
                            </>
                        )}{" "}
                        Se borran sus calificaciones en la materia que venían del bloque anterior
                        {confirming?.blockId ? " y se copian las del nuevo, si tiene" : ""}. Las calificaciones
                        capturadas en los bloques se conservan.
                    </>
                }
                loading={!!savingId}
                onClose={() => setConfirming(null)}
                onConfirm={() => confirming && save(confirming)}
            />
        </>
    );
}
