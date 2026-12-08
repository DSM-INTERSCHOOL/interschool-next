import { CoursePage } from "@/interfaces/IAcademicCatalog";
import { CourseCreate, CourseRead, CourseTreeNode, CourseUpdate, TermOption } from "@/interfaces/ICourse";
import { CurriculumSubjectRelationData, RelationshipPayload } from "@/interfaces/ICurriculumSubject";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

export const getCourse = async ({ schoolId, courseId }: ServiceArgs & { courseId: string }): Promise<CourseRead> => {
    const response = await courseApi.get<CourseRead>(`/${schoolId}/courses/${encodeURIComponent(courseId)}`);
    return response.data;
};

// Every course of a group in an academic year (root courses and sub-courses).
export const getGroupCourses = async ({
    schoolId,
    academicYearId,
    groupId,
}: ServiceArgs & { academicYearId: string; groupId: string }): Promise<CourseRead[]> => {
    const response = await courseApi.get<CoursePage<CourseRead>>(`/${schoolId}/courses`, {
        params: {
            filters: `academic_year_id:eq:${academicYearId},group_id:eq:${groupId}`,
            page: 1,
            per_page: 2000,
        },
    });
    return response.data.data;
};

// Grading periods of an academic stage in an academic year; with a group,
// the ones its courses take (its campus's own terms, if it has them, or the
// general ones).
export const getTermOptions = async ({
    schoolId,
    academicYearId,
    academicStageId,
    groupId,
}: ServiceArgs & { academicYearId: string; academicStageId: string; groupId?: string | null }): Promise<
    TermOption[]
> => {
    const response = await courseApi.get<TermOption[]>(`/${schoolId}/selector-terms`, {
        // This endpoint takes "field:op:value" (selector-courses takes "::").
        params: {
            filters: `academic_year_id:eq:${academicYearId},academic_stage_id:eq:${academicStageId}`,
            group_id: groupId || undefined,
        },
    });
    return response.data;
};

// Root courses of a group with their sub-courses nested. The response also
// lists the sub-courses at the top level, so callers keep `is_root` only.
export const getGroupCourseTree = async ({
    schoolId,
    academicYearId,
    groupId,
}: ServiceArgs & { academicYearId: string; groupId: string }): Promise<CourseTreeNode[]> => {
    const response = await courseApi.get<CoursePage<CourseTreeNode>>(`/${schoolId}/courses`, {
        params: {
            filters: `academic_year_id:eq:${academicYearId},group_id:eq:${groupId}`,
            merge_courses: true,
            include_leaves: true,
            page: 1,
            per_page: 2000,
        },
    });
    return response.data.data.filter((course) => course.is_root);
};

const coursePath = (schoolId: ServiceArgs["schoolId"], courseId: string) =>
    `/${schoolId}/courses/${encodeURIComponent(courseId)}`;

export const createCourse = async ({ schoolId, dto }: ServiceArgs & { dto: CourseCreate }): Promise<CourseRead> => {
    const response = await courseApi.post<CourseRead>(`/${schoolId}/courses`, dto);
    return response.data;
};

export const updateCourse = async ({
    schoolId,
    courseId,
    dto,
}: ServiceArgs & { courseId: string; dto: CourseUpdate }): Promise<CourseRead> => {
    const response = await courseApi.patch<CourseRead>(coursePath(schoolId, courseId), dto);
    return response.data;
};

// `propagate` also deletes the sub-courses.
export const deleteCourse = async ({
    schoolId,
    courseId,
    propagate = false,
}: ServiceArgs & { courseId: string; propagate?: boolean }): Promise<void> => {
    await courseApi.delete(coursePath(schoolId, courseId), { params: { propagate } });
};

interface ChildCourseArgs extends ServiceArgs {
    parentCourseId: string;
    childCourseId: string;
}

const childCoursePath = ({ schoolId, parentCourseId, childCourseId }: ChildCourseArgs) =>
    `${coursePath(schoolId, parentCourseId)}/child-courses/${encodeURIComponent(childCourseId)}`;

// Adds a sub-course; when the child course doesn't exist yet the API creates
// it from the subject in its id ("{school}-{year}-{group}-{subject}"). A record
// ("{school}-{year}-{group}-{subject}-R{n}" with recordNumber n) is created
// from the parent's subject, as a REGISTRO.
export const associateChildCourse = async ({
    payload,
    recordNumber,
    ...args
}: ChildCourseArgs & {
    payload: RelationshipPayload;
    recordNumber?: number;
}): Promise<CurriculumSubjectRelationData> => {
    const response = await courseApi.post<CurriculumSubjectRelationData>(childCoursePath(args), payload, {
        params: { force_create_child: true, ...(recordNumber ? { record_number: recordNumber } : {}) },
    });
    return response.data;
};

// `applyToSiblings`: the attributes and aggregations are changed for every
// child of the parent at once (each keeps its weights).
export const updateChildCourseRelation = async ({
    payload,
    applyToSiblings,
    ...args
}: ChildCourseArgs & {
    payload: RelationshipPayload;
    applyToSiblings?: boolean;
}): Promise<CurriculumSubjectRelationData> => {
    const response = await courseApi.patch<CurriculumSubjectRelationData>(childCoursePath(args), payload, {
        params: applyToSiblings ? { apply_to_siblings: true } : undefined,
    });
    return response.data;
};
