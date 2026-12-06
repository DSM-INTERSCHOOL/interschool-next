import { CoursePage } from "@/interfaces/IAcademicCatalog";
import { CoursePersonCreate, EnrollmentRow } from "@/interfaces/IEnrollment";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

// Every enrollment in the courses (and sub-courses) of a group in a year.
export const getGroupEnrollments = async ({
    schoolId,
    academicYearId,
    groupId,
}: ServiceArgs & { academicYearId: string; groupId: string }): Promise<EnrollmentRow[]> => {
    const response = await courseApi.get<CoursePage<EnrollmentRow>>(`/${schoolId}/enrollments`, {
        params: {
            filters_course: `academic_year_id:eq:${academicYearId},group_id:eq:${groupId}`,
            page: 1,
            per_page: 20000,
        },
        // The API answers 404 when there are no enrollments.
        validateStatus: (status) => (status >= 200 && status < 300) || status === 404,
    });
    return response.status === 404 ? [] : response.data.data;
};

// Every enrollment of a person in an academic year (courses and sub-courses).
export const getPersonEnrollments = async ({
    schoolId,
    personId,
    academicYearId,
}: ServiceArgs & { personId: string; academicYearId: string }): Promise<EnrollmentRow[]> => {
    const response = await courseApi.get<CoursePage<EnrollmentRow>>(`/${schoolId}/enrollments`, {
        params: {
            filters_person: `person_id:eq:${personId}`,
            filters_course: `academic_year_id:eq:${academicYearId}`,
            page: 1,
            per_page: 5000,
        },
        // The API answers 404 when there are no enrollments.
        validateStatus: (status) => (status >= 200 && status < 300) || status === 404,
    });
    return response.status === 404 ? [] : response.data.data;
};

// Enrolls the persons in a course of the group and in all its sub-courses.
// The role comes from the person's type in course-graph.
export const enrollInCourse = async ({
    schoolId,
    groupId,
    courseId,
    personIds,
}: ServiceArgs & { groupId: string; courseId: string; personIds: string[] }): Promise<void> => {
    await courseApi.post(
        `/${schoolId}/academic-groups/${encodeURIComponent(groupId)}/courses/${encodeURIComponent(courseId)}/enrollments`,
        { persons_ids: personIds },
    );
};

// Enrolls the students of a course in its sub-courses (every level) where
// they are missing, e.g. those added after they were enrolled. Returns how
// many enrollments were made.
export const completeCourseEnrollments = async ({
    schoolId,
    courseId,
}: ServiceArgs & { courseId: string }): Promise<number> => {
    const response = await courseApi.post<{ enrolled: number }>(
        `/${schoolId}/courses/${encodeURIComponent(courseId)}/enrollments/complete`,
    );
    return response.data.enrolled;
};

// Assigns a teacher to a course of the group: an enrollment with role TEACHER,
// as its TITULAR, ADJUNTO or ASISTENTE. With `includeSubCourses` it also
// covers the sub-courses, except records (course-graph rejects a record).
// Assigning again changes only the role (and its order).
export const assignTeacher = async ({
    schoolId,
    courseId,
    personId,
    includeSubCourses,
    teacherRole = "TITULAR",
}: ServiceArgs & {
    courseId: string;
    personId: string;
    includeSubCourses: boolean;
    teacherRole?: string;
}): Promise<void> => {
    await courseApi.post(`/${schoolId}/courses/${encodeURIComponent(courseId)}/teachers`, {
        person_id: personId,
        include_sub_courses: includeSubCourses,
        teacher_role: teacherRole,
    });
};

// Removes a teacher from a course (and, optionally, its sub-courses); only the
// TEACHER enrollments are deleted.
export const removeTeacher = async ({
    schoolId,
    courseId,
    personId,
    includeSubCourses,
}: ServiceArgs & { courseId: string; personId: string; includeSubCourses: boolean }): Promise<void> => {
    await courseApi.delete(
        `/${schoolId}/courses/${encodeURIComponent(courseId)}/teachers/${encodeURIComponent(personId)}`,
        { params: { include_sub_courses: includeSubCourses } },
    );
};

// Deleting an enrollment also deletes the person's enrollments in the
// course's sub-courses. An enrollment that no longer exists (404) counts as
// deleted.
export const deleteEnrollment = async ({
    schoolId,
    enrollmentId,
}: ServiceArgs & { enrollmentId: string }): Promise<void> => {
    await courseApi.delete(`/${schoolId}/enrollments/${encodeURIComponent(enrollmentId)}`, {
        validateStatus: (status) => (status >= 200 && status < 300) || status === 404,
    });
};

// Course-graph has its own copy of the persons; a student must exist there
// before being enrolled. Returns false when it doesn't.
export const coursePersonExists = async ({
    schoolId,
    personId,
}: ServiceArgs & { personId: string }): Promise<boolean> => {
    const response = await courseApi.get(`/${schoolId}/persons/${encodeURIComponent(personId)}`, {
        validateStatus: (status) => status === 200 || status === 404,
    });
    return response.status === 200;
};

// Creates or updates the course-graph copy of a person.
export const upsertCoursePerson = async ({
    schoolId,
    person,
}: ServiceArgs & { person: CoursePersonCreate }): Promise<void> => {
    await courseApi.put(`/${schoolId}/persons`, person);
};
