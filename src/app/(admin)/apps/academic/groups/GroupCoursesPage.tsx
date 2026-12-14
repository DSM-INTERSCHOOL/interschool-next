"use client";

import { useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { CourseTreeNode } from "@/interfaces/ICourse";
import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { deleteCourse } from "@/services/course.service";
import { completeCourseEnrollments } from "@/services/enrollment.service";

import { AssignTeacherModal } from "../components/AssignTeacherModal";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { TeacherTag } from "../components/TeacherTag";
import { courseGradeConfigPath } from "../grade-configs/constants";
import {
    TeacherRef,
    TeacherRole,
    assignCourseTeacher,
    changeTeacherRole,
    hasTeachableSubCourses,
    removeCourseTeacher,
    teacherLabel,
} from "../lib/teachers";
import { SUBJECT_TYPE_OPTIONS } from "../subjects/constants";
import { AddCoursesModal, allCourseIds } from "./components/AddCoursesModal";
import { ChildCourseModal, ChildCourseTarget } from "./components/ChildCourseModal";
import { CloneGroupModal } from "./components/CloneGroupModal";
import { CourseFormModal, CourseFormTarget } from "./components/CourseFormModal";
import { GROUPS_PATH, blockLinksPath, groupEnrollmentsPath } from "./constants";
import { useGroupCourses, useGroupCurriculum, useStageCatalog } from "./hooks";

// A course to delete; `parent` is set for sub-courses.
type DeleteTarget = { course: CourseTreeNode; parent: CourseTreeNode | null };

const typeLabel = (type?: string | null) =>
    type ? (SUBJECT_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type) : "—";

// Course ids are "{school}-{year}-{group}-{subject}[-R{record}]"; show the
// part after the group, which tells records ("98-R1", "98-R2") apart.
const courseKey = (course: CourseTreeNode) => {
    const prefix = `${course.school_id}-${course.academic_year_id}-${course.group_id}-`;
    return course.course_id.startsWith(prefix) ? course.course_id.slice(prefix.length) : course.subject_id;
};

const recordNumber = (course: CourseTreeNode) => {
    if (course.record_number != null) return course.record_number;
    const key = courseKey(course);
    const suffix = key.startsWith(`${course.subject_id}-`) ? key.slice(course.subject_id.length + 1) : "";
    const match = /^R?(\d+)$/.exec(suffix);
    return match ? Number(match[1]) : null;
};

// Records can't have sub-courses.
const isRecord = (course: CourseTreeNode) => course.subject_type === "REGISTRO" || recordNumber(course) != null;

interface GroupCoursesPageProps {
    groupKey: string;
    initialYear?: string;
}

// Courses of a group in an academic year: the subjects the group takes, with
// their sub-courses, as stored in course-graph.
export default function GroupCoursesPage({ groupKey, initialYear }: GroupCoursesPageProps) {
    const {
        group,
        coreGroups,
        years,
        academicYearId,
        setAcademicYearId,
        roots,
        rows,
        enrolledCount,
        teachers,
        toggle,
        expandAll,
        collapseAll,
        loading,
        error,
        reload,
        siblingsOf,
        move,
    } = useGroupCourses(groupKey, initialYear);
    const [moving, setMoving] = useState<string | null>(null);

    const moveCourse = async (course: CourseTreeNode, parent: CourseTreeNode | null, direction: -1 | 1) => {
        setMoving(course.course_id);
        setActionError(null);
        try {
            await move(course, parent, direction);
        } catch (err) {
            setActionError(getApiErrorMessage(err, "No se pudo cambiar el orden"));
        } finally {
            setMoving(null);
        }
    };
    const [courseTarget, setCourseTarget] = useState<CourseFormTarget | null>(null);
    const [addOpen, setAddOpen] = useState(false);
    const [cloneOpen, setCloneOpen] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [childTarget, setChildTarget] = useState<ChildCourseTarget | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [teacherTarget, setTeacherTarget] = useState<CourseTreeNode | null>(null);
    const [teacherRemoval, setTeacherRemoval] = useState<{ course: CourseTreeNode; teacher: TeacherRef } | null>(null);
    const [teacherBusy, setTeacherBusy] = useState(false);

    // Assigns or removes a teacher, then reloads the courses.
    const runTeacherAction = async (action: () => Promise<string>) => {
        setTeacherBusy(true);
        setActionError(null);
        setMessage(null);
        let ok = true;
        try {
            setMessage(await action());
        } catch (err) {
            ok = false;
            setActionError(getApiErrorMessage(err, "Error al actualizar los profesores"));
        }
        await reload();
        setTeacherBusy(false);
        return ok;
    };

    const handleAssignTeacher = async (teacher: CoreStudentResult, includeSubCourses: boolean, role: TeacherRole) => {
        if (!teacherTarget) return;
        const course = teacherTarget;
        const ok = await runTeacherAction(() => assignCourseTeacher(course, teacher, includeSubCourses, role));
        if (ok) setTeacherTarget(null);
    };

    const stageKey = group?.academic_stage?.academic_stage_key;
    const catalog = useStageCatalog(stageKey, addOpen || childTarget?.mode === "create");
    // The curriculum the group follows (none: it works from the catalog).
    const plan = useGroupCurriculum({
        group,
        roots,
        curriculums: catalog.curriculums,
        programKeys: coreGroups.programKeys,
        modalityKeys: coreGroups.modalityKeys,
        enabled: childTarget?.mode === "create",
    });

    const afterSave = () => {
        setCourseTarget(null);
        setChildTarget(null);
        setMessage(null);
        reload();
    };

    const existingCourseIds = useMemo(() => new Set(allCourseIds(roots)), [roots]);

    const afterChildSave = (text: string | null, close: boolean) => {
        if (close) setChildTarget(null);
        setMessage(text);
        reload();
    };

    const afterAdd = (text: string, close: boolean) => {
        if (close) setAddOpen(false);
        setMessage(text);
        reload();
    };

    // Always deletes the whole subtree: sub-courses left behind would have no
    // parent and no longer be roots, so no screen would show them.
    const handleDelete = async () => {
        if (!deleteTarget) return;
        try {
            setDeleting(true);
            setActionError(null);
            const { schoolId } = getOrgConfig();
            await deleteCourse({ schoolId, courseId: deleteTarget.course.course_id, propagate: true });
            setDeleteTarget(null);
            reload();
        } catch (err) {
            setActionError(getApiErrorMessage(err, "Error al eliminar"));
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    };

    const hasChildren = roots.some((root) => root.child_courses?.length);

    // Sub-courses with fewer students than their subject (added after the
    // students were enrolled), per subject.
    const missingByRoot = useMemo(() => {
        const missing = new Map<string, number>();
        const descendants = (course: CourseTreeNode): CourseTreeNode[] =>
            (course.child_courses ?? []).flatMap((child) => [child.child_course, ...descendants(child.child_course)]);
        roots.forEach((root) => {
            const students = enrolledCount.get(root.course_id) ?? 0;
            const short = descendants(root).filter((child) => (enrolledCount.get(child.course_id) ?? 0) < students);
            if (students > 0 && short.length) missing.set(root.course_id, short.length);
        });
        return missing;
    }, [roots, enrolledCount]);
    const missingSubCourses = [...missingByRoot.values()].reduce((total, count) => total + count, 0);
    const [completing, setCompleting] = useState(false);

    const completeEnrollments = async () => {
        try {
            setCompleting(true);
            setActionError(null);
            setMessage(null);
            const { schoolId } = getOrgConfig();
            let enrolled = 0;
            for (const courseId of missingByRoot.keys())
                enrolled += await completeCourseEnrollments({ schoolId, courseId });
            setMessage(
                enrolled === 1
                    ? "Se hizo 1 inscripción en sub-cursos"
                    : `Se hicieron ${enrolled} inscripciones en sub-cursos`,
            );
        } catch (err) {
            setActionError(getApiErrorMessage(err, "Error al completar las inscripciones"));
        } finally {
            setCompleting(false);
            reload();
        }
    };
    const totalStudents = Math.max(0, ...roots.map((root) => enrolledCount.get(root.course_id) ?? 0));

    if (!coreGroups.loading && !group)
        return (
            <>
                <PageTitle title={`Grupo ${groupKey}`} />
                <div className="mt-6">
                    <ErrorAlert message={coreGroups.error ?? `El grupo ${groupKey} no existe en el sistema central`} />
                    <Link href={GROUPS_PATH} className="btn btn-ghost">
                        <span className="iconify lucide--arrow-left size-4"></span>
                        Volver a grupos
                    </Link>
                </div>
            </>
        );

    return (
        <>
            <div>
                <h3 className="text-lg font-medium">
                    Materias del grupo {groupKey}
                    {group?.label && group.label !== groupKey && (
                        <span className="text-base-content/60 font-normal"> · {group.label}</span>
                    )}
                </h3>
                <p className="text-base-content/70 text-sm">
                    {group?.academic_stage?.description ?? "…"}
                    {group?.program_year && <> · Grado {group.program_year.description}</>}
                </p>
            </div>
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="flex flex-wrap items-end justify-between gap-4">
                            <SelectField
                                label="Ciclo escolar"
                                value={academicYearId}
                                options={years}
                                onChange={setAcademicYearId}
                                placeholder="Selecciona un ciclo"
                                className="w-64"
                            />
                            <Link href={GROUPS_PATH} className="btn btn-ghost">
                                <span className="iconify lucide--arrow-left size-4"></span>
                                Regresar
                            </Link>
                        </div>
                    </div>
                </div>

                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <ErrorAlert message={error} />
                        <ErrorAlert message={actionError} />
                        {message && (
                            <div className="alert alert-success mb-4">
                                <span className="iconify lucide--check-circle size-6"></span>
                                <div>{message}</div>
                            </div>
                        )}

                        {missingSubCourses > 0 && (
                            <div className="alert alert-warning mb-4">
                                <span className="iconify lucide--users size-5"></span>
                                <div className="text-sm">
                                    {missingSubCourses === 1
                                        ? "1 sub-curso tiene"
                                        : `${missingSubCourses} sub-cursos tienen`}{" "}
                                    menos alumnos que su materia: se agregaron después de inscribirlos. La captura no
                                    depende de ello, pero puedes inscribir en ellos a los alumnos de su materia.
                                </div>
                                <button
                                    className="btn btn-sm btn-warning"
                                    onClick={completeEnrollments}
                                    disabled={completing}>
                                    {completing ? (
                                        <span className="loading loading-spinner loading-xs"></span>
                                    ) : (
                                        <span className="iconify lucide--user-check size-4"></span>
                                    )}
                                    Completar inscripciones
                                </button>
                            </div>
                        )}

                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-2">
                                <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => {
                                        setMessage(null);
                                        setAddOpen(true);
                                    }}
                                    disabled={!group || !academicYearId}>
                                    <span className="iconify lucide--plus size-4"></span>
                                    Agregar materia
                                </button>
                                <Link
                                    href={groupEnrollmentsPath({ groupKey, stageKey, academicYearId })}
                                    className="btn btn-outline btn-sm">
                                    <span className="iconify lucide--user-plus size-4"></span>
                                    Inscripciones
                                </Link>
                                <button
                                    className="btn btn-outline btn-sm"
                                    onClick={() => setCloneOpen(true)}
                                    disabled={!group || !academicYearId || roots.length === 0}
                                    title={roots.length === 0 ? "El grupo no tiene materias en este ciclo" : undefined}>
                                    <span className="iconify lucide--copy size-4"></span>
                                    Clonar
                                </button>
                            </div>
                            {hasChildren && (
                                <div className="flex gap-2">
                                    <button className="btn btn-ghost btn-sm" onClick={expandAll}>
                                        <span className="iconify lucide--chevrons-down size-4"></span>
                                        Expandir todo
                                    </button>
                                    <button className="btn btn-ghost btn-sm" onClick={collapseAll}>
                                        <span className="iconify lucide--chevrons-up size-4"></span>
                                        Contraer todo
                                    </button>
                                </div>
                            )}
                        </div>

                        {loading ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando materias..." />
                            </div>
                        ) : roots.length === 0 ? (
                            <p className="text-base-content/60 py-12 text-center">
                                El grupo no tiene materias en el ciclo {academicYearId}. Elige otro ciclo o agrega
                                materias.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="table-zebra table w-full">
                                    <thead>
                                        <tr>
                                            <th className="w-20 text-center">Posición</th>
                                            <th>Clave</th>
                                            <th>Materia</th>
                                            <th>Tipo</th>
                                            <th>Profesor</th>
                                            <th className="text-center" title="Horas efectivas de clase">
                                                Horas
                                            </th>
                                            <th className="text-center">Inscritos</th>
                                            <th className="text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.map((row) => {
                                            const { course, depth, childCount, expanded, parent } = row;
                                            const enrolled = enrolledCount.get(course.course_id) ?? 0;
                                            const courseTeachers = teachers.get(course.course_id) ?? [];
                                            return (
                                                <tr key={`${parent?.course_id ?? ""}>${course.course_id}`}>
                                                    <td className="text-center whitespace-nowrap">
                                                        {(() => {
                                                            const siblings = siblingsOf(course, parent);
                                                            const index = siblings.findIndex(
                                                                (sibling) => sibling.course_id === course.course_id,
                                                            );
                                                            const busy = moving !== null;
                                                            return (
                                                                <div className="flex items-center justify-center gap-0.5">
                                                                    <span className="text-base-content/60 w-6 text-right">
                                                                        {course.position ?? "—"}
                                                                    </span>
                                                                    {index >= 0 && siblings.length > 1 && (
                                                                        <>
                                                                            <button
                                                                                className="btn btn-ghost btn-xs btn-square"
                                                                                onClick={() =>
                                                                                    moveCourse(course, parent, -1)
                                                                                }
                                                                                disabled={busy || index === 0}
                                                                                title="Subir"
                                                                                aria-label={`Subir ${course.name}`}>
                                                                                <span className="iconify lucide--arrow-up size-3.5"></span>
                                                                            </button>
                                                                            <button
                                                                                className="btn btn-ghost btn-xs btn-square"
                                                                                onClick={() =>
                                                                                    moveCourse(course, parent, 1)
                                                                                }
                                                                                disabled={
                                                                                    busy ||
                                                                                    index === siblings.length - 1
                                                                                }
                                                                                title="Bajar"
                                                                                aria-label={`Bajar ${course.name}`}>
                                                                                {moving === course.course_id ? (
                                                                                    <span className="loading loading-spinner loading-xs"></span>
                                                                                ) : (
                                                                                    <span className="iconify lucide--arrow-down size-3.5"></span>
                                                                                )}
                                                                            </button>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            );
                                                        })()}
                                                    </td>
                                                    <td className="font-mono text-sm whitespace-nowrap">
                                                        {courseKey(course)}
                                                    </td>
                                                    <td className="min-w-64">
                                                        <div
                                                            className="flex items-center gap-1"
                                                            style={{ paddingLeft: `${depth * 1.5}rem` }}>
                                                            {childCount > 0 ? (
                                                                <button
                                                                    className="btn btn-ghost btn-xs btn-square"
                                                                    onClick={() => toggle(course.course_id)}
                                                                    aria-label={expanded ? "Contraer" : "Expandir"}>
                                                                    <span
                                                                        className={`iconify size-4 ${expanded ? "lucide--chevron-down" : "lucide--chevron-right"}`}></span>
                                                                </button>
                                                            ) : (
                                                                <span className="inline-block w-6"></span>
                                                            )}
                                                            <span className={depth === 0 ? "font-medium" : ""}>
                                                                {course.name}
                                                            </span>
                                                            {recordNumber(course) != null && (
                                                                <span className="badge badge-ghost badge-sm">
                                                                    Registro {recordNumber(course)}
                                                                </span>
                                                            )}
                                                            {childCount > 0 && (
                                                                <span className="badge badge-ghost badge-sm">
                                                                    {childCount}
                                                                </span>
                                                            )}
                                                            {course.divisible && (
                                                                <span className="badge badge-info badge-sm badge-soft">
                                                                    Por bloques
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="whitespace-nowrap">
                                                        {typeLabel(course.subject_type)}
                                                    </td>
                                                    <td className="w-72 max-w-72">
                                                        {isRecord(course) ? (
                                                            <span className="text-base-content/30">—</span>
                                                        ) : courseTeachers.length === 0 ? (
                                                            <span className="text-base-content/40 text-sm">
                                                                Sin profesor
                                                            </span>
                                                        ) : (
                                                            <div className="flex flex-col items-start gap-1">
                                                                {courseTeachers.map((teacher) => (
                                                                    <TeacherTag
                                                                        key={teacher.personId}
                                                                        teacher={teacher}
                                                                        disabled={teacherBusy}
                                                                        onRemove={() =>
                                                                            setTeacherRemoval({ course, teacher })
                                                                        }
                                                                        onRoleChange={(role) =>
                                                                            runTeacherAction(() =>
                                                                                changeTeacherRole(
                                                                                    course,
                                                                                    teacher,
                                                                                    role,
                                                                                ),
                                                                            )
                                                                        }
                                                                    />
                                                                ))}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="text-center">
                                                        {course.total_hours != null ? (
                                                            course.total_hours
                                                        ) : (
                                                            <span className="text-base-content/40">—</span>
                                                        )}
                                                    </td>
                                                    <td className="text-center">
                                                        {enrolled > 0 ? (
                                                            enrolled
                                                        ) : (
                                                            <span className="text-base-content/40">0</span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <div className="flex justify-end gap-1">
                                                            {(course.divisible || course.subject_type === "BLOQUE") && (
                                                                <Link
                                                                    href={blockLinksPath(course.course_id)}
                                                                    className="btn btn-ghost btn-xs"
                                                                    title={
                                                                        course.divisible
                                                                            ? "Bloques de los alumnos"
                                                                            : "Alumnos del bloque"
                                                                    }>
                                                                    <span className="iconify lucide--blocks size-4"></span>
                                                                </Link>
                                                            )}
                                                            {!isRecord(course) && (
                                                                <button
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Asignar profesor"
                                                                    disabled={teacherBusy}
                                                                    onClick={() => setTeacherTarget(course)}>
                                                                    <span className="iconify lucide--user-plus size-4"></span>
                                                                </button>
                                                            )}
                                                            {!isRecord(course) && (
                                                                <button
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Agregar sub-curso"
                                                                    onClick={() =>
                                                                        setChildTarget({
                                                                            mode: "create",
                                                                            parent: course,
                                                                        })
                                                                    }>
                                                                    <span className="iconify lucide--git-branch-plus size-4"></span>
                                                                </button>
                                                            )}
                                                            {parent && row.relation && (
                                                                <button
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Editar cómo se agregan sus calificaciones"
                                                                    onClick={() =>
                                                                        setChildTarget({
                                                                            mode: "edit",
                                                                            parent,
                                                                            child: course,
                                                                            relation: row.relation!,
                                                                        })
                                                                    }>
                                                                    <span className="iconify lucide--sliders-horizontal size-4"></span>
                                                                </button>
                                                            )}
                                                            {depth === 0 && course.is_root && (
                                                                <Link
                                                                    href={courseGradeConfigPath(course.course_id)}
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Configuración de calificaciones">
                                                                    <span className="iconify lucide--clipboard-check size-4"></span>
                                                                </Link>
                                                            )}
                                                            <button
                                                                className="btn btn-ghost btn-xs"
                                                                title="Editar"
                                                                onClick={() =>
                                                                    setCourseTarget({ mode: "edit", course })
                                                                }>
                                                                <span className="iconify lucide--pencil size-4"></span>
                                                            </button>
                                                            <button
                                                                className="btn btn-ghost btn-xs text-error"
                                                                title={parent ? "Eliminar sub-curso" : "Eliminar"}
                                                                onClick={() => setDeleteTarget({ course, parent })}>
                                                                <span className="iconify lucide--trash-2 size-4"></span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        {!loading && roots.length > 0 && (
                            <p className="text-base-content/60 mt-2 text-sm">
                                {roots.length} materias · {totalStudents} alumnos inscritos
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {group && (
                <AddCoursesModal
                    isOpen={addOpen}
                    group={group}
                    academicYearId={academicYearId}
                    roots={roots}
                    subjects={catalog.subjects}
                    curriculums={catalog.curriculums}
                    catalogLoading={catalog.loading}
                    programKeys={coreGroups.programKeys}
                    modalityKeys={coreGroups.modalityKeys}
                    onClose={() => setAddOpen(false)}
                    onAdded={afterAdd}
                />
            )}
            {group && (
                <CloneGroupModal
                    isOpen={cloneOpen}
                    group={group}
                    academicYearId={academicYearId}
                    subjectCount={roots.length}
                    allGroups={coreGroups.allGroups}
                    years={years}
                    programKeys={coreGroups.programKeys}
                    modalityKeys={coreGroups.modalityKeys}
                    onClose={() => {
                        setCloneOpen(false);
                        reload();
                    }}
                />
            )}
            <CourseFormModal target={courseTarget} onClose={() => setCourseTarget(null)} onSaved={afterSave} />
            <ChildCourseModal
                target={childTarget}
                subjects={catalog.subjects}
                plan={plan}
                stageKey={stageKey}
                onSubjectCreated={catalog.addSubject}
                existingCourseIds={existingCourseIds}
                catalogLoading={catalog.loading}
                onClose={() => setChildTarget(null)}
                onSaved={afterChildSave}
            />
            <ConfirmModal
                isOpen={deleteTarget !== null}
                title={deleteTarget?.parent ? "Eliminar sub-curso" : "Eliminar materia del grupo"}
                message={
                    deleteTarget && (
                        <>
                            ¿Eliminar <b>{deleteTarget.course.name}</b>
                            {deleteTarget.parent ? (
                                <>
                                    {" "}
                                    de <b>{deleteTarget.parent.name}</b>
                                </>
                            ) : (
                                <> del grupo en el ciclo {academicYearId}</>
                            )}
                            ?{deleteTarget.course.child_courses?.length ? " Se eliminan también sus sub-cursos." : ""}{" "}
                            Las inscripciones
                            {(enrolledCount.get(deleteTarget.course.course_id) ?? 0) > 0 &&
                                ` (${enrolledCount.get(deleteTarget.course.course_id)} alumnos)`}{" "}
                            se eliminan y sus calificaciones dejan de estar disponibles.
                        </>
                    )
                }
                loading={deleting}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDelete}
            />
            <AssignTeacherModal
                course={teacherTarget}
                hasSubCourses={!!teacherTarget && hasTeachableSubCourses(teacherTarget)}
                assignedIds={(teacherTarget ? (teachers.get(teacherTarget.course_id) ?? []) : []).map(
                    (teacher) => teacher.personId,
                )}
                busy={teacherBusy}
                onClose={() => setTeacherTarget(null)}
                onAssign={handleAssignTeacher}
            />
            <ConfirmModal
                isOpen={teacherRemoval !== null}
                title="Quitar profesor"
                message={
                    teacherRemoval && (
                        <>
                            ¿Quitar a <b>{teacherLabel(teacherRemoval.teacher)}</b> como profesor de{" "}
                            <b>{teacherRemoval.course.name}</b>?
                        </>
                    )
                }
                confirmLabel="Quitar"
                optionLabel={
                    teacherRemoval && hasTeachableSubCourses(teacherRemoval.course)
                        ? "Quitarlo también de sus sub-cursos"
                        : undefined
                }
                loading={teacherBusy}
                onClose={() => setTeacherRemoval(null)}
                onConfirm={async (includeSubCourses) => {
                    const target = teacherRemoval;
                    setTeacherRemoval(null);
                    if (target)
                        await runTeacherAction(() =>
                            removeCourseTeacher(target.course, target.teacher, includeSubCourses),
                        );
                }}
            />
        </>
    );
}
