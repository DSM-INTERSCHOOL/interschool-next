"use client";

import { useEffect, useMemo, useState } from "react";

import { CourseTreeNode } from "@/interfaces/ICourse";
import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGroupCourseTree } from "@/services/course.service";
import { enrollInCourse, getPersonEnrollments } from "@/services/enrollment.service";

import { ErrorAlert } from "../../components/FormFields";
import { ChecklistItem, SubjectChecklist } from "../../groups/components/SubjectChecklist";
import { ensureCoursePerson, studentFullName } from "../../lib/enrollmentSync";

// Where the student was just placed, by the keys course-graph uses.
export interface GroupCoursesPlacement {
    yearKey: string;
    stageKey: string;
    groupKey: string;
    programKey: string | null;
    modalityKey: string | null;
    programYearKey: string | null;
}

interface GroupCoursesModalProps {
    student: CoreStudentResult;
    placement: GroupCoursesPlacement;
    onClose: (message: string | null) => void; // what was done (null: nothing)
}

const countSubCourses = (course: CourseTreeNode): number =>
    (course.child_courses ?? []).reduce((total, child) => total + 1 + countSubCourses(child.child_course), 0);

// (a course without the value is for any)
const fits = (value: string | null | undefined, wanted: string | null) => !wanted || !value || String(value) === wanted;

// The group's subjects for the student: its root courses of the year in the
// stage (with their program, modality and grade when the course has them),
// the divisible ones too, not the blocks (picked per student elsewhere).
const groupRoots = (tree: CourseTreeNode[], placement: GroupCoursesPlacement) =>
    tree
        .filter(
            (course) =>
                course.is_root &&
                (course.subject_type ?? "") !== "BLOQUE" &&
                course.academic_stage_id === placement.stageKey &&
                fits(course.academic_program_id, placement.programKey) &&
                fits(course.academic_modality_id, placement.modalityKey) &&
                fits(course.program_year_id, placement.programYearKey),
        )
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name, "es"));

// Asked after a group enrollment is saved: enroll the student in the group's
// subjects (each with its sub-courses), all of them checked; those they're
// already in are shown as such. Closes by itself when there's nothing left
// to enroll in. Mount it only while open.
export function GroupCoursesModal({ student, placement, onClose }: GroupCoursesModalProps) {
    const [courses, setCourses] = useState<CourseTreeNode[]>([]);
    const [enrolled, setEnrolled] = useState<Set<string>>(new Set());
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const { schoolId } = getOrgConfig();
        Promise.all([
            getGroupCourseTree({ schoolId, academicYearId: placement.yearKey, groupId: placement.groupKey }),
            getPersonEnrollments({ schoolId, personId: student.person_internal_id, academicYearId: placement.yearKey }),
        ])
            .then(([tree, rows]) => {
                if (cancelled) return;
                const roots = groupRoots(tree, placement);
                const already = new Set(rows.map((row) => row.course_id));
                const pending = roots.filter((course) => !already.has(course.course_id));
                if (pending.length === 0) return onClose(null);
                setCourses(roots);
                setEnrolled(already);
                setSelected(new Set(pending.map((course) => course.course_id)));
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar las materias del grupo")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
        // (loaded once: the placement doesn't change while it's open)
    }, []);

    const items = useMemo<ChecklistItem[]>(
        () =>
            courses.map((course) => {
                const subCourses = countSubCourses(course);
                return {
                    id: course.course_id,
                    name: course.name,
                    code: course.subject_id,
                    addedNote: enrolled.has(course.course_id) ? "ya inscrito" : undefined,
                    cells: [
                        <span key="sub" className="text-base-content/70 text-sm">
                            {subCourses > 0 ? subCourses : "—"}
                        </span>,
                    ],
                };
            }),
        [courses, enrolled],
    );

    const handleEnroll = async () => {
        const toEnroll = courses.filter((course) => selected.has(course.course_id));
        if (toEnroll.length === 0) return;
        setSaving(true);
        setError(null);
        const { schoolId } = getOrgConfig();
        const failed: string[] = [];
        let added = 0;
        try {
            await ensureCoursePerson({
                person_internal_id: student.person_internal_id,
                person_id: student.id,
                legacy_person_id: student.legacy_person_id,
                given_name: student.given_name,
                paternal_name: student.paternal_name,
                maternal_name: student.maternal_name,
            });
            for (const course of toEnroll) {
                try {
                    await enrollInCourse({
                        schoolId,
                        groupId: course.group_id,
                        courseId: course.course_id,
                        personIds: [student.person_internal_id],
                    });
                    added += 1;
                } catch (err) {
                    failed.push(`${course.name}: ${getApiErrorMessage(err, "error")}`);
                }
            }
        } catch (err) {
            failed.push(getApiErrorMessage(err, "No se pudo registrar al alumno en las materias"));
        }
        setSaving(false);
        if (failed.length) {
            setError(`No se pudo inscribir en: ${failed.join(" · ")}`);
            return;
        }
        onClose(`Se inscribió en ${added === 1 ? "1 materia" : `${added} materias`} del grupo ${placement.groupKey}`);
    };

    return (
        <div className="modal modal-open">
            <div className="modal-box flex max-h-[90vh] max-w-2xl flex-col">
                <h3 className="text-lg font-bold">Inscribir en las materias del grupo</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    {studentFullName(student)} · Grupo {placement.groupKey} · Ciclo {placement.yearKey}
                </p>
                <p className="text-base-content/70 mt-2 text-sm">
                    ¿Inscribirlo también en las materias del grupo? Las de bloque no se incluyen: se asignan en
                    Inscripción Bloque Masiva.
                </p>

                <div className="mt-3">
                    <ErrorAlert message={error} />
                </div>

                <div className="mt-2 flex min-h-0 flex-1 flex-col">
                    <SubjectChecklist
                        columns={["Submaterias"]}
                        items={items}
                        selected={selected}
                        onChange={setSelected}
                        loading={loading}
                        disabled={saving}
                        emptyText="El grupo no tiene materias en el ciclo"
                    />
                </div>
                <p className="text-base-content/60 mt-1 text-xs">
                    Al inscribir en una materia también se inscribe en sus submaterias.
                </p>

                <div className="modal-action mt-4 items-center">
                    <span className="text-base-content/70 mr-auto text-sm">
                        {selected.size} seleccionada{selected.size === 1 ? "" : "s"}
                    </span>
                    <button className="btn btn-ghost" onClick={() => onClose(null)} disabled={saving}>
                        Ahora no
                    </button>
                    <button
                        className="btn btn-primary"
                        onClick={handleEnroll}
                        disabled={saving || loading || selected.size === 0}>
                        {saving ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : (
                            `Inscribir (${selected.size})`
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
