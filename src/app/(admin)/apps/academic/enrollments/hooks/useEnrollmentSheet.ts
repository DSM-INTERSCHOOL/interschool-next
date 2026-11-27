import { useCallback, useEffect, useMemo, useState } from "react";

import { CourseTreeNode } from "@/interfaces/ICourse";
import { EnrollmentRow, GroupStudent } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGroupCourseTree } from "@/services/course.service";
import { deleteEnrollment, enrollInCourse, getGroupEnrollments } from "@/services/enrollment.service";
import { getGroupStudents } from "@/services/group-student.service";

import { YearOption } from "../../hooks/useCoreGroups";
import { coreWarning, ensureCoursePerson, studentFullName, syncCoreSubjectEnrollments } from "../../lib/enrollmentSync";

export interface StudentRow {
    personId: string; // core person_internal_id = course-graph person_id
    name: string;
    inGroup: boolean; // listed in the core group; false = only enrolled in course-graph
    student: GroupStudent | null;
    enrolled: Set<string>; // root course ids
}

export type EnrollmentStatus = "complete" | "partial" | "none";

export const statusOf = (row: StudentRow, courseCount: number): EnrollmentStatus =>
    row.enrolled.size === 0 ? "none" : row.enrolled.size >= courseCount ? "complete" : "partial";

const byPosition = (a: CourseTreeNode, b: CourseTreeNode) =>
    (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name, "es");

const enrollmentName = (row: EnrollmentRow) =>
    [row.person_second_name, row.person_third_name, row.person_first_name]
        .map((part) => part?.trim())
        .filter((part, i, parts) => part && parts.indexOf(part) === i)
        .join(" ");

// Course ids of a course and all its sub-courses.
const subtreeIds = (course: CourseTreeNode): string[] => [
    course.course_id,
    ...(course.child_courses ?? []).flatMap((child) => subtreeIds(child.child_course)),
];

// Students of a group (core) against the group's courses (course-graph):
// who is enrolled in which root course, and actions to enroll/unenroll.
// Enrolling in a root course also enrolls in its sub-courses (API side);
// unenrolling removes the enrollments of the whole subtree.
export const useEnrollmentSheet = (year: YearOption | null, groupKey: string, groupIds: number[]) => {
    const [students, setStudents] = useState<GroupStudent[]>([]);
    const [courses, setCourses] = useState<CourseTreeNode[]>([]);
    const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const academicYearId = year?.value ?? "";
    const coreYearId = year?.id;
    const groupIdsKey = groupIds.join(",");

    const load = useCallback(async () => {
        if (!academicYearId || !groupKey || coreYearId == null) return;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const ids = groupIdsKey ? groupIdsKey.split(",").map(Number) : [];
            const [studentList, tree, enrollmentList] = await Promise.all([
                ids.length ? getGroupStudents({ academicYearId: coreYearId, groupIds: ids }) : Promise.resolve([]),
                getGroupCourseTree({ schoolId, academicYearId, groupId: groupKey }),
                getGroupEnrollments({ schoolId, academicYearId, groupId: groupKey }),
            ]);
            setStudents(studentList);
            setCourses(tree.sort(byPosition));
            setEnrollments(enrollmentList.filter((enrollment) => enrollment.role_type === "STUDENT"));
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cargar las inscripciones"));
        } finally {
            setLoading(false);
        }
    }, [academicYearId, coreYearId, groupKey, groupIdsKey]);

    useEffect(() => {
        setStudents([]);
        setCourses([]);
        setEnrollments([]);
        setMessage(null);
        setActionError(null);
        load();
    }, [load]);

    // Which root course each course id belongs to.
    const rootOf = useMemo(() => {
        const map = new Map<string, string>();
        courses.forEach((root) => subtreeIds(root).forEach((id) => map.set(id, root.course_id)));
        return map;
    }, [courses]);

    // Enrollments per "person|root course", sub-courses included.
    const enrollmentsByRoot = useMemo(() => {
        const map = new Map<string, EnrollmentRow[]>();
        enrollments.forEach((enrollment) => {
            const root = rootOf.get(enrollment.course_id);
            if (!root) return;
            const key = `${enrollment.person_id}|${root}`;
            map.set(key, [...(map.get(key) ?? []), enrollment]);
        });
        return map;
    }, [enrollments, rootOf]);

    const rows = useMemo<StudentRow[]>(() => {
        const rootIds = new Set(courses.map((course) => course.course_id));
        const enrolledIn = new Map<string, Set<string>>();
        enrollments
            .filter((enrollment) => rootIds.has(enrollment.course_id))
            .forEach((enrollment) => {
                const set = enrolledIn.get(enrollment.person_id) ?? new Set<string>();
                set.add(enrollment.course_id);
                enrolledIn.set(enrollment.person_id, set);
            });

        const result: StudentRow[] = [];
        const seen = new Set<string>();
        students.forEach((student) => {
            if (seen.has(student.person_internal_id)) return;
            seen.add(student.person_internal_id);
            result.push({
                personId: student.person_internal_id,
                name: studentFullName(student),
                inGroup: true,
                student,
                enrolled: enrolledIn.get(student.person_internal_id) ?? new Set(),
            });
        });
        // Enrolled in the group's courses but no longer in the core group.
        enrollments.forEach((enrollment) => {
            if (seen.has(enrollment.person_id)) return;
            seen.add(enrollment.person_id);
            result.push({
                personId: enrollment.person_id,
                name: enrollmentName(enrollment),
                inGroup: false,
                student: null,
                enrolled: enrolledIn.get(enrollment.person_id) ?? new Set(),
            });
        });
        return result.sort((a, b) => Number(b.inGroup) - Number(a.inGroup) || a.name.localeCompare(b.name, "es"));
    }, [students, enrollments, courses]);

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

    const enroll = (personIds: string[], courseIds: string[]) =>
        run("Inscribiendo...", async () => {
            const { schoolId } = getOrgConfig();
            const targets = rows.filter((row) => personIds.includes(row.personId));
            for (const row of targets) if (row.student) await ensureCoursePerson(row.student);
            let count = 0;
            let failed = 0;
            for (const courseId of courseIds) {
                const course = courses.find((c) => c.course_id === courseId);
                const pending = targets.filter((row) => !row.enrolled.has(courseId));
                if (!course || pending.length === 0) continue;
                await enrollInCourse({
                    schoolId,
                    groupId: groupKey,
                    courseId,
                    personIds: pending.map((row) => row.personId),
                });
                count += pending.length;
                failed += await syncCoreSubjectEnrollments(
                    pending.filter((row) => row.student).map((row) => ({ groupEnrollment: row.student!, course })),
                    true,
                );
            }
            setActionError(coreWarning(failed));
            return count === 0
                ? "No había inscripciones pendientes"
                : count === 1
                  ? "Se registró 1 inscripción"
                  : `Se registraron ${count} inscripciones`;
        });

    const unenroll = (personIds: string[], courseIds: string[]) =>
        run("Dando de baja...", async () => {
            const { schoolId } = getOrgConfig();
            let count = 0;
            const removed: { groupEnrollment: GroupStudent; course: CourseTreeNode }[] = [];
            for (const personId of personIds) {
                const row = rows.find((r) => r.personId === personId);
                for (const courseId of courseIds) {
                    const found = enrollmentsByRoot.get(`${personId}|${courseId}`) ?? [];
                    if (found.length === 0) continue;
                    // Deleting the root enrollment also deletes the ones of its
                    // sub-courses (API side). Sub-course enrollments without a
                    // root one are deleted one by one.
                    const root = found.find((enrollment) => enrollment.course_id === courseId);
                    const ids = (root ? [root] : found).map((enrollment) => enrollment.enrollment_internal_id);
                    for (const enrollmentId of ids) await deleteEnrollment({ schoolId, enrollmentId });
                    count++;
                    const course = courses.find((c) => c.course_id === courseId);
                    if (row?.student && course) removed.push({ groupEnrollment: row.student, course });
                }
            }
            setActionError(coreWarning(await syncCoreSubjectEnrollments(removed, false)));
            return count === 0
                ? "No había inscripciones que dar de baja"
                : count === 1
                  ? "Se dio de baja 1 inscripción"
                  : `Se dieron de baja ${count} inscripciones`;
        });

    return {
        rows,
        courses,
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
