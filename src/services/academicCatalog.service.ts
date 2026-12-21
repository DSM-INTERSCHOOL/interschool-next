import {
    AcademicCategoryRead,
    AcademyRead,
    CatalogFormData,
    CatalogItem,
    CoursePage,
    DepartmentRead,
    FacultyRead,
} from "@/interfaces/IAcademicCatalog";
import { useAuthStore } from "@/store/useAuthStore";

import courseApi from "./courseApi";

// Academies, categories, departments and faculties have the same CRUD in the
// course-graph API; only the path and the field prefix change
// (academy_id/academy_name, category_id/category_name, …).
export type AcademicCatalogKey = "academies" | "categories" | "departments" | "faculties";

const FIELD_PREFIX: Record<AcademicCatalogKey, string> = {
    academies: "academy",
    categories: "category",
    departments: "department",
    faculties: "faculty",
};

interface ServiceArgs {
    schoolId: string | number | null;
    catalog: AcademicCatalogKey;
}

interface ItemArgs extends ServiceArgs {
    id: string;
}

type RawCatalogRow = AcademyRead | AcademicCategoryRead | DepartmentRead | FacultyRead;

const toItem = (catalog: AcademicCatalogKey, raw: RawCatalogRow): CatalogItem => {
    const prefix = FIELD_PREFIX[catalog];
    const row = raw as unknown as Record<string, string>;
    return {
        id: row[`${prefix}_id`],
        name: row[`${prefix}_name`],
        index: raw.index === null || raw.index === undefined ? "" : String(raw.index),
        created: raw.created,
        modified: raw.modified,
    };
};

const currentUserId = () => {
    const personId = useAuthStore.getState().personId;
    return personId ? String(personId) : undefined;
};

export const getCatalogItems = async ({
    schoolId,
    catalog,
    page,
    perPage,
}: ServiceArgs & { page: number; perPage: number }): Promise<CoursePage<CatalogItem>> => {
    const response = await courseApi.get<CoursePage<RawCatalogRow>>(`/${schoolId}/${catalog}`, {
        params: { page, per_page: perPage },
    });
    return {
        data: response.data.data.map((raw) => toItem(catalog, raw)),
        total_pages: response.data.total_pages,
    };
};

// Whole catalog, for dropdowns (catalogs are small: a handful of rows).
export const getAllCatalogItems = async ({ schoolId, catalog }: ServiceArgs): Promise<CatalogItem[]> => {
    const response = await courseApi.get<CoursePage<RawCatalogRow>>(`/${schoolId}/${catalog}`);
    return response.data.data
        .map((raw) => toItem(catalog, raw))
        .sort((a, b) => Number(a.index || 0) - Number(b.index || 0) || a.name.localeCompare(b.name));
};

export const getCatalogItem = async ({ schoolId, catalog, id }: ItemArgs): Promise<CatalogItem> => {
    const response = await courseApi.get(`/${schoolId}/${catalog}/${encodeURIComponent(id)}`);
    // The API answers 200 with an empty body for an unknown ID.
    if (!response.data) throw new Error(`No existe el registro '${id}'`);
    return toItem(catalog, response.data);
};

// `index` goes as a string: the API takes an int on create (and coerces "3"),
// but a string on some updates (AcademyUpdate.index), where a number fails.
export const createCatalogItem = async ({
    schoolId,
    catalog,
    dto,
}: ServiceArgs & { dto: CatalogFormData }): Promise<CatalogItem> => {
    const prefix = FIELD_PREFIX[catalog];
    const body: Record<string, unknown> = {
        school_id: String(schoolId),
        [`${prefix}_id`]: dto.id.trim(),
        [`${prefix}_name`]: dto.name.trim(),
        created_by: currentUserId(),
        modified_by: currentUserId(),
    };
    if (dto.index.trim()) body.index = dto.index.trim();
    const response = await courseApi.post(`/${schoolId}/${catalog}`, body);
    return toItem(catalog, response.data);
};

export const updateCatalogItem = async ({
    schoolId,
    catalog,
    id,
    dto,
}: ItemArgs & { dto: CatalogFormData }): Promise<CatalogItem> => {
    const prefix = FIELD_PREFIX[catalog];
    const body: Record<string, unknown> = {
        [`${prefix}_name`]: dto.name.trim(),
        modified_by: currentUserId(),
    };
    if (dto.index.trim()) body.index = dto.index.trim();
    const response = await courseApi.patch(`/${schoolId}/${catalog}/${encodeURIComponent(id)}`, body);
    return toItem(catalog, response.data);
};

export const deleteCatalogItem = async ({ schoolId, catalog, id }: ItemArgs): Promise<void> => {
    await courseApi.delete(`/${schoolId}/${catalog}/${encodeURIComponent(id)}`);
};
