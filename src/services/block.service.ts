import { BlockLinkChange, BlockLinkResult, BlockLinks, StageBlockLinks, StudentBlockLinks } from "@/interfaces/IBlock";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

// A course taken by blocks: its students with their block and the blocks it
// can take. A block: its students with the course each takes it for.
export const getBlockLinks = async ({
    schoolId,
    courseId,
}: ServiceArgs & { courseId: string }): Promise<BlockLinks> => {
    const response = await courseApi.get<BlockLinks>(`/${schoolId}/courses/${courseId}/block-links`);
    return response.data;
};

// Sets the block of each student (null: none). Each student has its result.
export const setBlockLinks = async ({
    schoolId,
    courseId,
    changes,
}: ServiceArgs & { courseId: string; changes: BlockLinkChange[] }): Promise<BlockLinkResult[]> => {
    const response = await courseApi.put<BlockLinkResult[]>(`/${schoolId}/courses/${courseId}/block-links`, changes);
    return response.data;
};

// A student's courses taken by blocks in a year, each with its block.
export const getStudentBlockLinks = async ({
    schoolId,
    personId,
    academicYearId,
}: ServiceArgs & { personId: string; academicYearId: string }): Promise<StudentBlockLinks> => {
    const response = await courseApi.get<StudentBlockLinks>(`/${schoolId}/persons/${personId}/block-links`, {
        params: { academic_year_id: academicYearId },
    });
    return response.data;
};

// Every student of the courses of a year and stage taken by blocks, with
// their block, and the blocks they can take.
export const getStageBlockLinks = async ({
    schoolId,
    academicYearId,
    academicStageId,
}: ServiceArgs & { academicYearId: string; academicStageId: string }): Promise<StageBlockLinks> => {
    const response = await courseApi.get<StageBlockLinks>(`/${schoolId}/block-enrollments`, {
        params: { academic_year_id: academicYearId, academic_stage_id: academicStageId },
    });
    return response.data;
};
