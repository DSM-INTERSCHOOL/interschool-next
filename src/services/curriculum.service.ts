import { CoursePage } from "@/interfaces/IAcademicCatalog";
import { CurriculumCreate, CurriculumRead, CurriculumUpdate } from "@/interfaces/ICurriculum";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

interface CurriculumArgs extends ServiceArgs {
    curriculumId: string;
}

const curriculumPath = (schoolId: ServiceArgs["schoolId"], curriculumId: string) =>
    `/${schoolId}/curriculums/${encodeURIComponent(curriculumId)}`;

export const getCurriculums = async ({
    schoolId,
    page,
    perPage,
}: ServiceArgs & { page: number; perPage: number }): Promise<CoursePage<CurriculumRead>> => {
    const response = await courseApi.get<CoursePage<CurriculumRead>>(`/${schoolId}/curriculums`, {
        params: { page, per_page: perPage },
    });
    return response.data;
};

export const getCurriculum = async ({ schoolId, curriculumId }: CurriculumArgs): Promise<CurriculumRead> => {
    const response = await courseApi.get<CurriculumRead>(curriculumPath(schoolId, curriculumId));
    return response.data;
};

export const createCurriculum = async ({
    schoolId,
    dto,
}: ServiceArgs & { dto: CurriculumCreate }): Promise<CurriculumRead> => {
    const response = await courseApi.post<CurriculumRead>(`/${schoolId}/curriculums`, dto);
    return response.data;
};

export const updateCurriculum = async ({
    schoolId,
    curriculumId,
    dto,
}: CurriculumArgs & { dto: CurriculumUpdate }): Promise<CurriculumRead> => {
    const response = await courseApi.patch<CurriculumRead>(curriculumPath(schoolId, curriculumId), dto);
    return response.data;
};

export const deleteCurriculum = async ({ schoolId, curriculumId }: CurriculumArgs): Promise<void> => {
    await courseApi.delete(curriculumPath(schoolId, curriculumId));
};

// A school has a handful of curriculums: load them all for the list/filters.
export const getAllCurriculums = async ({ schoolId }: ServiceArgs): Promise<CurriculumRead[]> => {
    const data = await getCurriculums({ schoolId, page: 1, perPage: 1000 });
    return data.data;
};
