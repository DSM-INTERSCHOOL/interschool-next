"use client";

import { useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";

import { AssignTeacherModal } from "../../components/AssignTeacherModal";
import { ConfirmModal } from "../../components/ConfirmModal";
import { ErrorAlert } from "../../components/FormFields";
import { TeacherTag } from "../../components/TeacherTag";
import { TeacherRef, teacherLabel } from "../../lib/teachers";
import { subjectTypeLabel } from "../../subjects/constants";
import { TeacherCourseRow, useTeacherAssignments } from "../hooks/useTeacherAssignments";

interface TeachersPanelProps {
    academicYearId: string;
    groupKey: string;
}

interface AssignTarget {
    row: TeacherCourseRow;
    teachers: TeacherRef[]; // already assigned
}

// Teachers of the group's courses: assign or remove them per course, any type
// except records.
export function TeachersPanel({ academicYearId, groupKey }: TeachersPanelProps) {
    const { rows, teachersByCourse, loading, error, busy, actionError, message, assign, remove, changeRole } =
        useTeacherAssignments(academicYearId, groupKey);
    const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);
    const [removeTarget, setRemoveTarget] = useState<{ row: TeacherCourseRow; teacher: TeacherRef } | null>(null);

    if (loading && rows.length === 0) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando materias y profesores..." />
            </div>
        );
    }

    return (
        <>
            <ErrorAlert message={error} />
            <ErrorAlert message={actionError} />
            {message && (
                <div className="alert alert-success mb-4">
                    <span className="iconify lucide--check-circle size-6"></span>
                    <div>{message}</div>
                </div>
            )}

            {rows.length === 0 ? (
                <p className="text-base-content/60 py-12 text-center">
                    El grupo no tiene materias en el ciclo {academicYearId}.
                </p>
            ) : (
                <>
                    <div className="overflow-x-auto">
                        <table className="table-zebra table-sm table w-full table-fixed">
                            <colgroup>
                                <col />
                                <col className="w-40" />
                                <col className="w-80" />
                                <col className="w-40" />
                            </colgroup>
                            <thead>
                                <tr>
                                    <th>Materia</th>
                                    <th>Tipo</th>
                                    <th>Profesores</th>
                                    <th className="text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => {
                                    const { course, depth } = row;
                                    const teachers = teachersByCourse.get(course.course_id) ?? [];
                                    return (
                                        <tr key={course.course_id}>
                                            <td className="truncate">
                                                <div
                                                    className="flex items-center gap-1"
                                                    style={{ paddingLeft: depth * 20 }}>
                                                    {depth > 0 && (
                                                        <span className="iconify lucide--corner-down-right text-base-content/40 size-3.5 shrink-0"></span>
                                                    )}
                                                    <span className={depth === 0 ? "font-medium" : ""}>
                                                        {course.name}
                                                    </span>
                                                    <span className="text-base-content/50 ml-1 font-mono text-xs">
                                                        {course.subject_id}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="text-base-content/70 text-sm whitespace-nowrap">
                                                {subjectTypeLabel(course.subject_type)}
                                            </td>
                                            <td>
                                                {teachers.length === 0 ? (
                                                    <span className="text-base-content/40 text-sm">Sin profesor</span>
                                                ) : (
                                                    <div className="flex flex-col items-start gap-1">
                                                        {teachers.map((teacher) => (
                                                            <TeacherTag
                                                                key={teacher.personId}
                                                                teacher={teacher}
                                                                disabled={busy}
                                                                onRemove={() => setRemoveTarget({ row, teacher })}
                                                                onRoleChange={(role) =>
                                                                    changeRole(course, teacher, role)
                                                                }
                                                            />
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="text-right">
                                                <button
                                                    className="btn btn-ghost btn-xs"
                                                    disabled={busy}
                                                    onClick={() => setAssignTarget({ row, teachers })}>
                                                    <span className="iconify lucide--user-plus size-4"></span>
                                                    Asignar profesor
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-base-content/50 mt-2 text-xs">
                        Los profesores salen del sistema central. Se pueden asignar a cualquier materia o sub-curso,
                        excepto a los registros.
                    </p>
                </>
            )}

            <AssignTeacherModal
                course={assignTarget?.row.course ?? null}
                hasSubCourses={!!assignTarget?.row.hasSubCourses}
                assignedIds={assignTarget?.teachers.map((teacher) => teacher.personId) ?? []}
                busy={busy}
                onClose={() => setAssignTarget(null)}
                onAssign={async (teacher, includeSubCourses, role) => {
                    if (!assignTarget) return;
                    const ok = await assign(assignTarget.row.course, teacher, includeSubCourses, role);
                    if (ok) setAssignTarget(null);
                }}
            />

            <ConfirmModal
                isOpen={removeTarget !== null}
                title="Quitar profesor"
                message={
                    <>
                        ¿Quitar a {removeTarget && teacherLabel(removeTarget.teacher)} como profesor de{" "}
                        {removeTarget?.row.course.name}?
                    </>
                }
                confirmLabel="Quitar"
                optionLabel={removeTarget?.row.hasSubCourses ? "Quitarlo también de sus sub-cursos" : undefined}
                loading={busy}
                onClose={() => setRemoveTarget(null)}
                onConfirm={async (includeSubCourses) => {
                    const target = removeTarget;
                    setRemoveTarget(null);
                    if (target) await remove(target.row.course, target.teacher, includeSubCourses);
                }}
            />
        </>
    );
}
