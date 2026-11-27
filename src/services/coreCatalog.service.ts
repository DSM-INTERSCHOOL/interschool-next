import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";

// Stages, programs, modalities and program years have the same CRUD in core:
// GET (list and by id), POST, PATCH and DELETE under /schools/{school}/{catalog}.
export type CoreCatalogKey = "academic-stages" | "academic-programs" | "academic-modalities" | "program-years";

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
