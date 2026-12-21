import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CatalogItem } from "@/interfaces/IAcademicCatalog";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import {
    AcademicCatalogKey,
    deleteCatalogItem,
    getAllCatalogItems,
    getCatalogItems,
    updateCatalogItem,
} from "@/services/academicCatalog.service";

// By their order (those without one last), then by name.
const byOrder = (a: CatalogItem, b: CatalogItem) =>
    (a.index === "") !== (b.index === "")
        ? a.index === ""
            ? 1
            : -1
        : Number(a.index || 0) - Number(b.index || 0) || a.name.localeCompare(b.name);

// Server-side pagination; the search box filters the loaded page by ID or
// name (the course-graph API only supports exact-match filters). `orderable`:
// the whole catalog by its order, which `move` changes.
export const useCatalogList = (catalog: AcademicCatalogKey, orderable = false) => {
    const [items, setItems] = useState<CatalogItem[]>([]);
    const [totalPages, setTotalPages] = useState(1);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [moving, setMoving] = useState(false);
    const [moveError, setMoveError] = useState<string | null>(null);
    // Only the latest request may update state.
    const requestSeq = useRef(0);

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            if (orderable) {
                const all = await getAllCatalogItems({ schoolId, catalog });
                if (seq !== requestSeq.current) return;
                setItems([...all].sort(byOrder));
                setTotalPages(1);
                return;
            }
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
    }, [catalog, page, pageSize, orderable]);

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

    // Moves an item one place up (-1) or down (1): the catalog is numbered
    // again 1, 2, 3... and the items whose order changed are saved.
    const move = async (id: string, step: number) => {
        const from = items.findIndex((item) => item.id === id);
        const to = from + step;
        if (from < 0 || to < 0 || to >= items.length) return;
        const next = [...items];
        [next[from], next[to]] = [next[to], next[from]];
        const numbered = next.map((item, position) => ({ ...item, index: String(position + 1) }));
        const changed = numbered.filter((item, position) => item.index !== next[position].index);
        setItems(numbered);
        setMoving(true);
        setMoveError(null);
        try {
            const { schoolId } = getOrgConfig();
            for (const item of changed)
                await updateCatalogItem({
                    schoolId,
                    catalog,
                    id: item.id,
                    dto: { id: item.id, name: item.name, index: item.index },
                });
        } catch (err) {
            setMoveError(getApiErrorMessage(err, "No se pudo guardar el nuevo orden"));
            await load();
        } finally {
            setMoving(false);
        }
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
        move,
        moving,
        moveError,
    };
};
