import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";

// Campuses, stages, programs, modalities and program years have the same CRUD
// in core: GET (list and by id), POST, PATCH and DELETE under
// /schools/{school}/{catalog}.
export type CoreCatalogKey =
    | "campuses"
    | "academic-stages"
    | "academic-programs"
    | "academic-modalities"
    | "program-years";

// A catalog row as core returns it (numeric id plus the catalog's fields).
export type CoreCatalogRow = { id: number } & Record<string, unknown>;

const catalogPath = (catalog: CoreCatalogKey, id?: number | string) => {
    const { schoolId } = getOrgConfig();
    return id === undefined ? `/${schoolId}/${catalog}` : `/${schoolId}/${catalog}/${encodeURIComponent(id)}`;
};

// The whole catalog (core doesn't paginate them).
export const getCoreCatalogRows = async (catalog: CoreCatalogKey): Promise<CoreCatalogRow[]> => {
    const response = await api.get<CoreCatalogRow[]>(catalogPath(catalog));
    return response.data;
};

export const getCoreCatalogRow = async (catalog: CoreCatalogKey, id: number | string): Promise<CoreCatalogRow> => {
    const response = await api.get<CoreCatalogRow>(catalogPath(catalog, id));
    return response.data;
};

export const createCoreCatalogRow = async (
    catalog: CoreCatalogKey,
    body: Record<string, unknown>,
): Promise<CoreCatalogRow> => {
    const response = await api.post<CoreCatalogRow>(catalogPath(catalog), body);
    return response.data;
};

// Core rejects the key and other create-only fields on update.
export const updateCoreCatalogRow = async (
    catalog: CoreCatalogKey,
    id: number | string,
    body: Record<string, unknown>,
): Promise<CoreCatalogRow> => {
    const response = await api.patch<CoreCatalogRow>(catalogPath(catalog, id), body);
    return response.data;
};

// Core answers 400 when other records use it (programs, groups, enrollments…).
export const deleteCoreCatalogRow = async (catalog: CoreCatalogKey, id: number | string): Promise<void> => {
    await api.delete(catalogPath(catalog, id));
};

// A campus's logo (PNG, JPG or GIF up to 1 MB): core keeps its public URL in
// logo_path and the academic reports show it on the left of their header.
export const uploadCampusLogo = async (campusId: number | string, file: File): Promise<CoreCatalogRow> => {
    const form = new FormData();
    form.append("file", file);
    const response = await api.post<CoreCatalogRow>(`${catalogPath("campuses", campusId)}/logo`, form, {
        headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
};

// The campus without a logo: its reports show the school's.
export const removeCampusLogo = async (campusId: number | string): Promise<CoreCatalogRow> => {
    const response = await api.delete<CoreCatalogRow>(`${catalogPath("campuses", campusId)}/logo`);
    return response.data;
};
