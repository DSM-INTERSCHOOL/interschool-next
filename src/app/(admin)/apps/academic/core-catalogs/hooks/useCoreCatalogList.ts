import { useCallback, useEffect, useMemo, useState } from "react";

import { getApiErrorMessage } from "@/lib/apiError";
import { CoreCatalogRow, deleteCoreCatalogRow, getCoreCatalogRows } from "@/services/coreCatalog.service";

import { forgetCampuses } from "../../hooks/useCampuses";
import { CoreCatalogConfig } from "../config";
import { CoreOptions } from "./useCoreCatalogOptions";

// The text a column shows: the option's label for ids, else the value.
export const cellText = (
    row: CoreCatalogRow,
    field: string,
    source: keyof CoreOptions | undefined,
    options: CoreOptions,
) => {
    const value = row[field];
    if (value === null || value === undefined || value === "") return "—";
    if (Array.isArray(value)) {
        // several ids (its campuses): their names
        if (value.length === 0) return "—";
        return value
            .map((id) => (source && options[source].find((option) => option.value === String(id))?.label) ?? String(id))
            .join(", ");
    }
    if (!source) return String(value);
    return options[source].find((option) => option.value === String(value))?.label ?? String(value);
};

const normalize = (text: string) =>
    text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

// Core returns the whole catalog: search and pagination happen here, on the
// rows `keep` leaves (the list's filters).
export const useCoreCatalogList = (
    config: CoreCatalogConfig,
    options: CoreOptions,
    keep?: (row: CoreCatalogRow) => boolean,
) => {
    const [rows, setRows] = useState<CoreCatalogRow[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            setRows(await getCoreCatalogRows(config.key));
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cargar los registros"));
        } finally {
            setLoading(false);
        }
    }, [config.key]);

    useEffect(() => {
        load();
    }, [load]);

    // Searches every column, parents by their label, accents aside; not the
    // campuses: their keys ("1", "2") would match every grade "1".
    const kept = useMemo(() => (keep ? rows.filter(keep) : rows), [rows, keep]);
    const filtered = useMemo(() => {
        const term = normalize(search.trim());
        if (!term) return kept;
        return kept.filter((row) =>
            config.columns
                .filter((column) => column.source !== "campuses")
                .some((column) => normalize(cellText(row, column.field, column.source, options)).includes(term)),
        );
    }, [kept, search, config.columns, options]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const items = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const changeSearch = (value: string) => {
        setSearch(value);
        setPage(1);
    };

    const changePageSize = (value: number) => {
        setPageSize(value);
        setPage(1);
    };

    const removeItem = async (id: number) => {
        await deleteCoreCatalogRow(config.key, id);
        if (config.key === "campuses") forgetCampuses();
        await load();
    };

    return {
        items,
        totalItems: rows.length,
        search,
        setSearch: changeSearch,
        page: currentPage,
        setPage,
        pageSize,
        setPageSize: changePageSize,
        totalPages,
        loading,
        error,
        removeItem,
    };
};
