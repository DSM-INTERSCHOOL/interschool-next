import { useCallback, useEffect, useMemo, useState } from "react";

import { ChildCourse, CourseTreeNode } from "@/interfaces/ICourse";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGroupCourseTree } from "@/services/course.service";
import { getGroupEnrollments } from "@/services/enrollment.service";

import { useAcademicYearOptions, useCoreGroups } from "../../hooks/useCoreGroups";
import { TeacherRef, teachersByCourse } from "../../lib/teachers";

export interface CourseRow {
    course: CourseTreeNode;
    depth: number;
    parent: CourseTreeNode | null;
    relation: ChildCourse["relationship_data"] | null;
    childCount: number;
    expanded: boolean;
}

const byPosition = (a: CourseTreeNode, b: CourseTreeNode) =>
    (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name, "es");

// A record's number (its own, or the "-R2" of its id); null for other courses.
const recordNumberOf = (course: CourseTreeNode) => {
    if (course.record_number != null) return course.record_number;
    const match = /-R(\d+)$/.exec(course.course_id);
    return match ? Number(match[1]) : null;
};

// Sub-courses: records by their number (R1, R2…), the others by position and
// name.
const byRecordThenPosition = (a: CourseTreeNode, b: CourseTreeNode) => {
    const recordA = recordNumberOf(a);
    const recordB = recordNumberOf(b);
    if (recordA != null && recordB != null && recordA !== recordB) return recordA - recordB;
    if ((recordA == null) !== (recordB == null)) return recordA == null ? -1 : 1;
    return byPosition(a, b) || a.course_id.localeCompare(b.course_id, "es", { numeric: true });
};

const childrenOf = (course: CourseTreeNode) =>
    [...(course.child_courses ?? [])].sort((a, b) => byRecordThenPosition(a.child_course, b.child_course));

// Courses of a group in an academic year (course-graph), as a tree. The group
// itself and the academic years come from the core.
export const useGroupCourses = (groupKey: string, initialYear?: string) => {
    const coreGroups = useCoreGroups();
    const { years, error: yearsError } = useAcademicYearOptions();
    const [academicYearId, setAcademicYearId] = useState(initialYear ?? "");
    const [roots, setRoots] = useState<CourseTreeNode[]>([]);
    const [enrolledCount, setEnrolledCount] = useState<Map<string, number>>(new Map());
    const [teachers, setTeachers] = useState<Map<string, TeacherRef[]>>(new Map());
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const group = coreGroups.allGroups.find((g) => g.academic_group_key === groupKey) ?? null;

    // Default to the most recent academic year.
    useEffect(() => {
        if (!academicYearId && years.length > 0) setAcademicYearId(years[0].value);
    }, [academicYearId, years]);

    const load = useCallback(async () => {
        if (!academicYearId) return;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const [tree, enrollments] = await Promise.all([
                getGroupCourseTree({ schoolId, academicYearId, groupId: groupKey }),
                getGroupEnrollments({ schoolId, academicYearId, groupId: groupKey }),
            ]);
            setRoots(tree.sort(byPosition));
            const counts = new Map<string, number>();
            enrollments
                .filter((enrollment) => enrollment.role_type === "STUDENT")
                .forEach((enrollment) => counts.set(enrollment.course_id, (counts.get(enrollment.course_id) ?? 0) + 1));
            setEnrolledCount(counts);
            setTeachers(teachersByCourse(enrollments));
        } catch (err) {
            setRoots([]);
            setError(getApiErrorMessage(err, "Error al cargar las materias del grupo"));
        } finally {
            setLoading(false);
        }
    }, [academicYearId, groupKey]);

    useEffect(() => {
        load();
    }, [load]);

    const rows = useMemo(() => {
        const result: CourseRow[] = [];
        const walk = (
            course: CourseTreeNode,
            depth: number,
            parent: CourseTreeNode | null,
            relation: CourseRow["relation"],
        ) => {
            const children = childrenOf(course);
            const isExpanded = expanded.has(course.course_id);
            result.push({ course, depth, parent, relation, childCount: children.length, expanded: isExpanded });
            if (isExpanded)
                children.forEach((child) => walk(child.child_course, depth + 1, course, child.relationship_data));
        };
        roots.forEach((root) => walk(root, 0, null, null));
        return result;
    }, [roots, expanded]);

    const toggle = (courseId: string) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(courseId)) next.delete(courseId);
            else next.add(courseId);
            return next;
        });

    const expandAll = () => {
        const ids = new Set<string>();
        const walk = (course: CourseTreeNode) => {
            if (course.child_courses?.length) ids.add(course.course_id);
            course.child_courses?.forEach((child) => walk(child.child_course));
        };
        roots.forEach(walk);
        setExpanded(ids);
    };

    const changeYear = (value: string) => {
        setAcademicYearId(value);
        setExpanded(new Set());
    };

    return {
        group,
        coreGroups,
        years,
        academicYearId,
        setAcademicYearId: changeYear,
        roots,
        rows,
        enrolledCount,
        teachers,
        toggle,
        expandAll,
        collapseAll: () => setExpanded(new Set()),
        loading: loading || coreGroups.loading,
        error: error ?? yearsError ?? coreGroups.error,
        reload: load,
    };
};
