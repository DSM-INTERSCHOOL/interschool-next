import { useCallback, useEffect, useMemo, useState } from "react";

import { CourseTreeNode } from "@/interfaces/ICourse";
import { CoreStudentResult, EnrollmentRow } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGroupCourseTree } from "@/services/course.service";
import { getGroupEnrollments } from "@/services/enrollment.service";

import {
    TeacherRef,
    TeacherRole,
    assignCourseTeacher,
    changeTeacherRole,
    teachersByCourse as groupTeachers,
    hasTeachableSubCourses,
    isRecordCourse,
    removeCourseTeacher,
} from "../../lib/teachers";

// A course of the group's tree that can have teachers (records can't).
export interface TeacherCourseRow {
    course: CourseTreeNode;
    depth: number;
    hasSubCourses: boolean; // sub-courses that can have teachers
}

const byPosition = (a: CourseTreeNode, b: CourseTreeNode) =>
    (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name, "es");

const childrenOf = (course: CourseTreeNode) =>
    (course.child_courses ?? []).map((child) => child.child_course).sort(byPosition);

// Teachers of a group's courses in a year.
export const useTeacherAssignments = (academicYearId: string, groupKey: string) => {
    const [courses, setCourses] = useState<CourseTreeNode[]>([]);
    const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!academicYearId || !groupKey) return;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const [tree, enrollmentList] = await Promise.all([
                getGroupCourseTree({ schoolId, academicYearId, groupId: groupKey }),
                getGroupEnrollments({ schoolId, academicYearId, groupId: groupKey }),
            ]);
            setCourses(tree.sort(byPosition));
            setEnrollments(enrollmentList);
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cargar los profesores"));
        } finally {
            setLoading(false);
        }
    }, [academicYearId, groupKey]);

    useEffect(() => {
        setCourses([]);
        setEnrollments([]);
        setMessage(null);
        setActionError(null);
        load();
    }, [load]);

    // The tree, depth first, without records.
    const rows = useMemo<TeacherCourseRow[]>(() => {
        const result: TeacherCourseRow[] = [];
        const walk = (course: CourseTreeNode, depth: number) => {
            result.push({ course, depth, hasSubCourses: hasTeachableSubCourses(course) });
            childrenOf(course)
                .filter((child) => !isRecordCourse(child))
                .forEach((child) => walk(child, depth + 1));
        };
        courses.filter((course) => !isRecordCourse(course)).forEach((course) => walk(course, 0));
        return result;
    }, [courses]);

    const teachersByCourse = useMemo(() => groupTeachers(enrollments), [enrollments]);

    // Runs an action, then reloads so the table shows the result.
    const run = async (action: () => Promise<string>): Promise<boolean> => {
        setBusy(true);
        setActionError(null);
        setMessage(null);
        let ok = true;
        try {
            setMessage(await action());
        } catch (err) {
            ok = false;
            setActionError(getApiErrorMessage(err, "Error al actualizar los profesores"));
        }
        await load();
        setBusy(false);
        return ok;
    };

    const assign = (
        course: CourseTreeNode,
        teacher: CoreStudentResult,
        includeSubCourses: boolean,
        role: TeacherRole,
    ) => run(() => assignCourseTeacher(course, teacher, includeSubCourses, role));

    const changeRole = (course: CourseTreeNode, teacher: TeacherRef, role: TeacherRole) =>
        run(() => changeTeacherRole(course, teacher, role));

    const remove = (course: CourseTreeNode, teacher: TeacherRef, includeSubCourses: boolean) =>
        run(() => removeCourseTeacher(course, teacher, includeSubCourses));

    return { rows, teachersByCourse, loading, error, busy, actionError, message, assign, remove, changeRole };
};
