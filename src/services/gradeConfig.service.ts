import {
    CourseGradeConfigs,
    CurriculumGradeConfigs,
    GradeConfigCreate,
    GradeConfigFields,
    GradeConfigRead,
    GradeRecalcResult,
} from "@/interfaces/IGradeConfig";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

const configsPath = (schoolId: ServiceArgs["schoolId"]) => `/${schoolId}/grade-configs`;

const configPath = (schoolId: ServiceArgs["schoolId"], gradeConfigId: string) =>
    `${configsPath(schoolId)}/${encodeURIComponent(gradeConfigId)}`;

// The general grade configs of the school (not those of a curriculum or a
// course),
// optionally of one stage.
export const getGradeConfigs = async ({
    schoolId,
    academicStageId,
}: ServiceArgs & { academicStageId?: string }): Promise<GradeConfigRead[]> => {
    const response = await courseApi.get<{ data: GradeConfigRead[] }>(configsPath(schoolId), {
        params: {
            filters: academicStageId ? `academic_stage_id:eq:${academicStageId}` : undefined,
            page: 1,
            per_page: 1000,
        },
        // The API answers 404 when there are none.
        validateStatus: (status) => (status >= 200 && status < 300) || status === 404,
    });
    return response.status === 404
        ? []
        : response.data.data.filter((config) => !config.curriculum_id && !config.course_id);
};

export const getCurriculumGradeConfigs = async ({
    schoolId,
    curriculumId,
}: ServiceArgs & { curriculumId: string }): Promise<CurriculumGradeConfigs> => {
    const response = await courseApi.get<CurriculumGradeConfigs>(
        `/${schoolId}/curriculums/${encodeURIComponent(curriculumId)}/grade-configs`,
    );
    return response.data;
};

export const getGradeConfig = async ({
    schoolId,
    gradeConfigId,
}: ServiceArgs & { gradeConfigId: string }): Promise<GradeConfigRead> => {
    const response = await courseApi.get<GradeConfigRead>(configPath(schoolId, gradeConfigId));
    return response.data;
};

export const createGradeConfig = async ({
    schoolId,
    dto,
}: ServiceArgs & { dto: GradeConfigCreate }): Promise<GradeConfigRead> => {
    const response = await courseApi.post<GradeConfigRead>(configsPath(schoolId), dto);
    return response.data;
};

// Replaces its settings and effective date (its scope and key don't change).
export const updateGradeConfig = async ({
    schoolId,
    gradeConfigId,
    dto,
}: ServiceArgs & { gradeConfigId: string; dto: GradeConfigFields }): Promise<GradeConfigRead> => {
    const response = await courseApi.patch<GradeConfigRead>(configPath(schoolId, gradeConfigId), dto);
    return response.data;
};

export const deleteGradeConfig = async ({
    schoolId,
    gradeConfigId,
}: ServiceArgs & { gradeConfigId: string }): Promise<void> => {
    await courseApi.delete(configPath(schoolId, gradeConfigId));
};

export const getCourseGradeConfigs = async ({
    schoolId,
    courseId,
}: ServiceArgs & { courseId: string }): Promise<CourseGradeConfigs> => {
    const response = await courseApi.get<CourseGradeConfigs>(
        `/${schoolId}/courses/${encodeURIComponent(courseId)}/grade-configs`,
    );
    return response.data;
};

// Recalculates the grades the config applies to (`dryRun`: only counts them).
// Who asks is stored on the config and on the grades.
export const recalculateGradeConfig = async ({
    schoolId,
    gradeConfigId,
    dryRun = false,
    personId,
}: ServiceArgs & { gradeConfigId: string; dryRun?: boolean; personId: string | null }): Promise<GradeRecalcResult> => {
    const response = await courseApi.post<GradeRecalcResult>(
        `${configPath(schoolId, gradeConfigId)}/recalculate`,
        { person_id: personId },
        { params: { dry_run: dryRun } },
    );
    return response.data;
};
