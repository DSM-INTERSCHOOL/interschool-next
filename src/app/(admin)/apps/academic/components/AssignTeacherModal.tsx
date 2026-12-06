"use client";

import { useEffect, useState } from "react";

import { CourseTreeNode } from "@/interfaces/ICourse";
import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { searchCoreTeachers } from "@/services/group-student.service";

import { studentFullName } from "../lib/enrollmentSync";
import { TEACHER_ROLE_OPTIONS, TeacherRole } from "../lib/teachers";
import { useStudentSearch } from "../student-enrollments/hooks/useStudentSearch";
import { subjectTypeLabel } from "../subjects/constants";
import { CheckboxField, ErrorAlert, SelectField } from "./FormFields";

interface AssignTeacherModalProps {
    course: CourseTreeNode | null; // null = closed
    hasSubCourses: boolean; // sub-courses that can have teachers
    assignedIds: string[]; // person_internal_id of the course's teachers
    busy: boolean;
    onClose: () => void;
    onAssign: (teacher: CoreStudentResult, includeSubCourses: boolean, role: TeacherRole) => void;
}

// Searches a teacher in the core and assigns it to a course.
export function AssignTeacherModal({
    course,
    hasSubCourses,
    assignedIds,
    busy,
    onClose,
    onAssign,
}: AssignTeacherModalProps) {
    const { query, setQuery, results, loading, error, tooShort } = useStudentSearch(
        searchCoreTeachers,
        "No se pudo buscar al profesor",
    );
    const [chosen, setChosen] = useState<CoreStudentResult | null>(null);
    const [includeSubCourses, setIncludeSubCourses] = useState(true);
    const [role, setRole] = useState<TeacherRole>("TITULAR");

    useEffect(() => {
        if (!course) return;
        setQuery("");
        setChosen(null);
        setIncludeSubCourses(true);
        // the first one is the titular; the next ones, adjuntos
        setRole(assignedIds.length ? "ADJUNTO" : "TITULAR");
    }, [course, setQuery]);

    if (!course) return null;
    const assigned = new Set(assignedIds);

    return (
        <div className="modal modal-open">
            <div className="modal-box flex max-h-[90vh] max-w-xl flex-col">
                <h3 className="text-lg font-bold">Asignar profesor</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    {course.name} · {subjectTypeLabel(course.subject_type)}
                </p>

                <label className="input mt-4 flex w-full items-center gap-2">
                    <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                    <input
                        type="text"
                        placeholder="Nombre, correo o clave del profesor"
                        className="grow"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        autoFocus
                    />
                    {loading && <span className="loading loading-spinner loading-xs"></span>}
                </label>
                <ErrorAlert message={error} />

                <div className="mt-3 min-h-40 flex-1 overflow-y-auto">
                    {tooShort ? (
                        <p className="text-base-content/60 py-8 text-center text-sm">
                            Escribe al menos 2 letras para buscar
                        </p>
                    ) : !loading && results.length === 0 ? (
                        <p className="text-base-content/60 py-8 text-center text-sm">No se encontraron profesores</p>
                    ) : (
                        <table className="table-sm table w-full table-fixed">
                            <colgroup>
                                <col className="w-28" />
                                <col />
                                <col className="w-28" />
                            </colgroup>
                            <thead>
                                <tr>
                                    <th>Clave</th>
                                    <th>Nombre</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {results.map((teacher) => {
                                    const already = assigned.has(teacher.person_internal_id);
                                    const active = chosen?.person_internal_id === teacher.person_internal_id;
                                    return (
                                        <tr
                                            key={teacher.person_internal_id}
                                            className={
                                                already
                                                    ? "opacity-50"
                                                    : `hover:bg-base-200 cursor-pointer ${active ? "bg-primary/10" : ""}`
                                            }
                                            aria-selected={active}
                                            onClick={() => !already && setChosen(teacher)}>
                                            <td className="font-mono text-sm">{teacher.person_internal_id || "—"}</td>
                                            <td className="truncate" title={studentFullName(teacher)}>
                                                {studentFullName(teacher)}
                                            </td>
                                            <td className="text-right">
                                                {already ? (
                                                    <span className="badge badge-ghost badge-sm">ya asignado</span>
                                                ) : (
                                                    active && (
                                                        <span className="iconify lucide--check text-primary size-4"></span>
                                                    )
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                <div className="mt-3">
                    <SelectField
                        label="Rol"
                        value={role}
                        options={TEACHER_ROLE_OPTIONS}
                        onChange={(value) => setRole(value as TeacherRole)}
                        hint="Un curso puede tener varios profesores: el titular encabeza las actas."
                    />
                </div>
                {hasSubCourses && (
                    <div className="mt-3">
                        <CheckboxField
                            label="Asignarlo también a sus sub-cursos"
                            checked={includeSubCourses}
                            onChange={setIncludeSubCourses}
                            hint="Los registros no llevan profesor y se omiten."
                            disabled={busy}
                        />
                    </div>
                )}

                <div className="modal-action mt-4">
                    <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
                        Cancelar
                    </button>
                    <button
                        className="btn btn-primary"
                        disabled={busy || !chosen}
                        onClick={() => chosen && onAssign(chosen, hasSubCourses && includeSubCourses, role)}>
                        {busy ? <span className="loading loading-spinner loading-sm"></span> : "Asignar"}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !busy && onClose()}></div>
        </div>
    );
}
