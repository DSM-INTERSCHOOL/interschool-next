import { CourseTreeNode } from "@/interfaces/ICourse";
import { CoreStudentResult, EnrollmentRow } from "@/interfaces/IEnrollment";
import { getOrgConfig } from "@/lib/orgConfig";
import { assignTeacher, removeTeacher } from "@/services/enrollment.service";

import { ensureCoursePerson } from "./enrollmentSync";

// A course's teacher is a person (type TEACHER) enrolled in it with role
// TEACHER. Any course can have teachers except records; several, each as its
// titular, adjunto or asistente.

export const TEACHER_ROLE = "TEACHER";

export type TeacherRole = "TITULAR" | "ADJUNTO" | "ASISTENTE";

export const TEACHER_ROLE_OPTIONS: { value: TeacherRole; label: string }[] = [
    { value: "TITULAR", label: "Titular" },
    { value: "ADJUNTO", label: "Adjunto" },
    { value: "ASISTENTE", label: "Asistente" },
];

export const teacherRoleLabel = (role?: string | null) =>
    TEACHER_ROLE_OPTIONS.find((option) => option.value === role)?.label ?? "Titular";

export interface TeacherRef {
    personId: string; // core person_internal_id = course-graph person_id
    name: string;
    role: TeacherRole;
    order: number;
}

export const teacherLabel = (teacher: TeacherRef) => `${teacher.personId} · ${teacher.name}`;

export const isRecordCourse = (course: CourseTreeNode) =>
    course.subject_type === "REGISTRO" || course.record_number != null;

// Whether the course has sub-courses that can have teachers.
export const hasTeachableSubCourses = (course: CourseTreeNode) =>
    (course.child_courses ?? []).some((child) => !isRecordCourse(child.child_course));

const personName = (row: EnrollmentRow) =>
    [row.person_second_name, row.person_third_name, row.person_first_name]
        .map((part) => part?.trim())
        .filter((part, i, parts) => part && parts.indexOf(part) === i)
        .join(" ") || row.person_id;

// Teachers per course id, from a group's enrollments (any role).
export const teachersByCourse = (enrollments: EnrollmentRow[]) => {
    const map = new Map<string, TeacherRef[]>();
    enrollments
        .filter((enrollment) => enrollment.role_type === TEACHER_ROLE)
        .forEach((enrollment) => {
            const list = map.get(enrollment.course_id) ?? [];
            if (!list.some((teacher) => teacher.personId === enrollment.person_id))
                list.push({
                    personId: enrollment.person_id,
                    name: personName(enrollment),
                    role: (enrollment.teacher_role as TeacherRole) || "TITULAR",
                    order: enrollment.teacher_order ?? 1,
                });
            map.set(enrollment.course_id, list);
        });
    // the titular first, then by order and name
    map.forEach((list) => list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "es")));
    return map;
};

// Assigns a core teacher; course-graph keeps its own copy of the person.
export const assignCourseTeacher = async (
    course: CourseTreeNode,
    teacher: CoreStudentResult,
    includeSubCourses: boolean,
    role: TeacherRole = "TITULAR",
): Promise<string> => {
    const { schoolId } = getOrgConfig();
    await ensureCoursePerson({ ...teacher, person_id: teacher.id }, TEACHER_ROLE);
    await assignTeacher({
        schoolId,
        courseId: course.course_id,
        personId: teacher.person_internal_id,
        includeSubCourses,
        teacherRole: role,
    });
    return `Se asignó a ${teacher.person_internal_id} como ${teacherRoleLabel(role).toLowerCase()} de ${course.name}${includeSubCourses ? " y sus sub-cursos" : ""}`;
};

// Changes the role of a teacher of the course (only in that course).
export const changeTeacherRole = async (
    course: CourseTreeNode,
    teacher: TeacherRef,
    role: TeacherRole,
): Promise<string> => {
    const { schoolId } = getOrgConfig();
    await assignTeacher({
        schoolId,
        courseId: course.course_id,
        personId: teacher.personId,
        includeSubCourses: false,
        teacherRole: role,
    });
    return `${teacherLabel(teacher)} es ${teacherRoleLabel(role).toLowerCase()} de ${course.name}`;
};

export const removeCourseTeacher = async (
    course: CourseTreeNode,
    teacher: TeacherRef,
    includeSubCourses: boolean,
): Promise<string> => {
    const { schoolId } = getOrgConfig();
    await removeTeacher({ schoolId, courseId: course.course_id, personId: teacher.personId, includeSubCourses });
    return `Se quitó a ${teacherLabel(teacher)} de ${course.name}${includeSubCourses ? " y sus sub-cursos" : ""}`;
};
