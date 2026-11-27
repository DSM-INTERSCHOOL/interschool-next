import { useCallback, useEffect, useMemo, useState } from "react";

import { CourseTreeNode } from "@/interfaces/ICourse";
import { CoreStudentResult, EnrollmentRow, GroupStudent } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGroupCourseTree } from "@/services/course.service";
import { deleteEnrollment, enrollInCourse, getPersonEnrollments } from "@/services/enrollment.service";
import { getStudentGroupEnrollments } from "@/services/group-student.service";

import { YearOption } from "../../hooks/useCoreGroups";
import { CoreStudent, coreWarning, ensureCoursePerson, syncCoreSubjectEnrollments } from "../../lib/enrollmentSync";

// One subject the student is enrolled in: the root course and the student's
// enrollments in it and in its sub-courses.
export interface EnrolledCourse {
    root: CourseTreeNode;
    rootEnrollment: EnrollmentRow | null; // null: only some sub-courses are enrolled
    enrollments: EnrollmentRow[];
    subCourseCount: number;
    enrolledSubCourses: number;
}

const subtree = (course: CourseTreeNode): CourseTreeNode[] => [
    course,
    ...(course.child_courses ?? []).flatMap((child) => subtree(child.child_course)),
];

const byPosition = (a: EnrolledCourse, b: EnrolledCourse) =>
    a.root.group_id.localeCompare(b.root.group_id, "es", { numeric: true }) ||
    (a.root.position ?? 0) - (b.root.position ?? 0) ||
    a.root.name.localeCompare(b.root.name, "es");

const toCoreStudent = (student: CoreStudentResult): CoreStudent => ({
    person_internal_id: student.person_internal_id,
    person_id: student.id,
    legacy_person_id: student.legacy_person_id,
    given_name: student.given_name,
    paternal_name: student.paternal_name,
    maternal_name: student.maternal_name,
});

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many.replace("{n}", String(count)));

// A student's enrollments in an academic year: their group in the core and
// the courses they're enrolled in (course-graph), with actions to enroll in
// more courses and to unenroll. Enrolling in a course also enrolls in its
// sub-courses (API side); unenrolling removes the whole subtree.
export const useStudentEnrollments = (year: YearOption | null, student: CoreStudentResult | null) => {
    const [groupEnrollments, setGroupEnrollments] = useState<GroupStudent[]>([]);
    const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
    const [trees, setTrees] = useState<CourseTreeNode[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const academicYearId = year?.value ?? "";
    const coreYearId = year?.id;
    const coreStudentId = student?.id;
    const personId = student?.person_internal_id ?? "";

    const load = useCallback(async () => {
        if (!academicYearId || coreYearId == null || coreStudentId == null || !personId) return;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const [groupRows, rows] = await Promise.all([
                getStudentGroupEnrollments({ academicYearId: coreYearId, personId: coreStudentId }),
                getPersonEnrollments({ schoolId, personId, academicYearId }),
            ]);
            const studentRows = rows.filter((row) => row.role_type === "STUDENT");
            // The groups' course trees tell which subject each enrollment belongs to.
            const groupIds = [...new Set(studentRows.map((row) => row.group_id))];
            const groupTrees = await Promise.all(
                groupIds.map((groupId) => getGroupCourseTree({ schoolId, academicYearId, groupId })),
            );
            setGroupEnrollments(groupRows);
            setEnrollments(studentRows);
            setTrees(groupTrees.flat());
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cargar las inscripciones del alumno"));
        } finally {
            setLoading(false);
        }
    }, [academicYearId, coreYearId, coreStudentId, personId]);

    useEffect(() => {
        setGroupEnrollments([]);
        setEnrollments([]);
        setTrees([]);
        setMessage(null);
        setActionError(null);
        load();
    }, [load]);

    // The student's group in the year (core); normally one.
    const groupEnrollment = groupEnrollments[0] ?? null;

    const courses = useMemo<EnrolledCourse[]>(() => {
        const rootOf = new Map<string, CourseTreeNode>();
        trees.forEach((root) => subtree(root).forEach((course) => rootOf.set(course.course_id, root)));
        const byRoot = new Map<string, EnrolledCourse>();
        enrollments.forEach((row) => {
            const root = rootOf.get(row.course_id);
            if (!root) return;
            const entry = byRoot.get(root.course_id) ?? {
                root,
                rootEnrollment: null,
                enrollments: [],
                subCourseCount: subtree(root).length - 1,
                enrolledSubCourses: 0,
            };
            entry.enrollments.push(row);
            if (row.course_id === root.course_id) entry.rootEnrollment = row;
            else entry.enrolledSubCourses++;
            byRoot.set(root.course_id, entry);
        });
        return [...byRoot.values()].sort(byPosition);
    }, [enrollments, trees]);

    const enrolledCourseIds = useMemo(() => new Set(enrollments.map((row) => row.course_id)), [enrollments]);

    // Runs an action and reloads before showing the result, so the message
    // and the table agree. Reloads after a failure too (it may be partial).
    const run = async (label: string, action: () => Promise<string>) => {
        setBusy(label);
        setActionError(null);
        setMessage(null);
        let result: string | null = null;
        try {
            result = await action();
        } catch (err) {
            setActionError(getApiErrorMessage(err, "Error al actualizar las inscripciones"));
        }
        await load();
        setMessage(result);
        setBusy(null);
    };

    const enroll = (toEnroll: CourseTreeNode[]) =>
        run("Inscribiendo...", async () => {
            if (!student) return "";
            const { schoolId } = getOrgConfig();
            await ensureCoursePerson(toCoreStudent(student));
            const failed: string[] = [];
            const added: CourseTreeNode[] = [];
            for (const course of toEnroll) {
                if (enrolledCourseIds.has(course.course_id)) continue;
                try {
                    await enrollInCourse({
                        schoolId,
                        groupId: course.group_id,
                        courseId: course.course_id,
                        personIds: [student.person_internal_id],
                    });
                    added.push(course);
                } catch (err) {
                    failed.push(`${course.name} (${course.group_id}): ${getApiErrorMessage(err, "error")}`);
                }
            }
            const warnings = [
                ...failed,
                groupEnrollment
                    ? coreWarning(
                          await syncCoreSubjectEnrollments(
                              added.map((course) => ({ groupEnrollment, course })),
                              true,
                          ),
                      )
                    : added.length
                      ? "El alumno no tiene grupo en el ciclo en el sistema central: las inscripciones no se registraron ahí"
                      : null,
            ].filter(Boolean);
            if (warnings.length) setActionError(warnings.join(" · "));
            return plural(added.length, "Se inscribió en 1 curso", "Se inscribió en {n} cursos");
        });

    const unenroll = (course: EnrolledCourse) =>
        run("Dando de baja...", async () => {
            const { schoolId } = getOrgConfig();
            // Deleting the root enrollment also deletes the ones of its
            // sub-courses (API side); sub-course enrollments without a root
            // one are deleted one by one.
            const ids = (course.rootEnrollment ? [course.rootEnrollment] : course.enrollments).map(
                (row) => row.enrollment_internal_id,
            );
            for (const enrollmentId of ids) await deleteEnrollment({ schoolId, enrollmentId });
            // The core keeps one enrollment per subject (placed in the
            // student's own group): keep it while another of the student's
            // courses has the same subject.
            const subjectStillEnrolled = courses.some(
                (other) => other !== course && other.rootEnrollment && other.root.subject_id === course.root.subject_id,
            );
            if (groupEnrollment && course.rootEnrollment && !subjectStillEnrolled) {
                const warning = coreWarning(
                    await syncCoreSubjectEnrollments([{ groupEnrollment, course: course.root }], false),
                );
                if (warning) setActionError(warning);
            }
            return `Se dio de baja de ${course.root.name}`;
        });

    return {
        groupEnrollment,
        groupEnrollments,
        courses,
        enrolledCourseIds,
        loading,
        error,
        busy,
        actionError,
        message,
        enroll,
        unenroll,
        reload: load,
    };
};
