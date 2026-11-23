import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CatalogItem } from "@/interfaces/IAcademicCatalog";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { AcademicCatalogKey, deleteCatalogItem, getCatalogItems } from "@/services/academicCatalog.service";

// Server-side pagination; the search box filters the loaded page by ID or
// name (the course-graph API only supports exact-match filters).
export const useCatalogList = (catalog: AcademicCatalogKey) => {
    const [items, setItems] = useState<CatalogItem[]>([]);
    const [totalPages, setTotalPages] = useState(1);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // Only the latest request may update state.
    const requestSeq = useRef(0);

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const data = await getCatalogItems({ schoolId, catalog, page, perPage: pageSize });
            if (seq !== requestSeq.current) return;
            // Deleting the last row of the last page leaves it empty -- step back.
            if (data.data.length === 0 && page > 1) {
                setPage(Math.max(1, data.total_pages));
                return;
            }
            setItems(data.data);
            setTotalPages(Math.max(1, data.total_pages));
        } catch (err) {
            if (seq !== requestSeq.current) return;
            setError(getApiErrorMessage(err, "Error al cargar los registros"));
        } finally {
            if (seq === requestSeq.current) setLoading(false);
        }
    }, [catalog, page, pageSize]);

    useEffect(() => {
        load();
    }, [load]);

    const filteredItems = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return items;
        return items.filter(
            (item) => item.id.toLowerCase().includes(term) || (item.name ?? "").toLowerCase().includes(term),
        );
    }, [items, search]);

    const changePageSize = (value: number) => {
        setPageSize(value);
        setPage(1);
    };

    const removeItem = async (id: string) => {
        const { schoolId } = getOrgConfig();
        await deleteCatalogItem({ schoolId, catalog, id });
        await load();
    };

    return {
        items: filteredItems,
        totalItems: items.length,
        search,
        setSearch,
        page,
        setPage,
        pageSize,
        setPageSize: changePageSize,
        totalPages,
        loading,
        error,
        removeItem,
        reload: load,
    };
};
