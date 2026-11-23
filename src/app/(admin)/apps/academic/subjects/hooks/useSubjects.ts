import { useCallback, useEffect, useRef, useState } from "react";

import { SubjectRead } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { deleteSubject, getSubjects } from "@/services/subject.service";

const SEARCH_DEBOUNCE_MS = 350;

// Server-side paginated and searched (schools have thousands of subjects).
// Any filter change goes back to page 1.
export const useSubjects = () => {
    const [subjects, setSubjects] = useState<SubjectRead[]>([]);
    const [totalPages, setTotalPages] = useState(1);
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [academicStageId, setAcademicStageId] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const requestSeq = useRef(0);

    useEffect(() => {
        const next = search.trim();
        if (next === debouncedSearch) return;
        const t = setTimeout(() => {
            setDebouncedSearch(next);
            setPage(1);
        }, SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(t);
    }, [search, debouncedSearch]);

    const clearSearch = () => {
        setSearch("");
        setDebouncedSearch("");
        setPage(1);
    };

    const changeAcademicStage = (value: string) => {
        setAcademicStageId(value);
        setPage(1);
    };

    const changePageSize = (value: number) => {
        setPageSize(value);
        setPage(1);
    };

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const data = await getSubjects({
                schoolId,
                page,
                perPage: pageSize,
                search: debouncedSearch || undefined,
                academicStageId: academicStageId || undefined,
            });
            if (seq !== requestSeq.current) return;
            if (data.data.length === 0 && page > 1 && data.total_pages > 0) {
                setPage(data.total_pages);
                return;
            }
            setSubjects(data.data);
            setTotalPages(Math.max(1, data.total_pages));
        } catch (err) {
            if (seq !== requestSeq.current) return;
            setError(getApiErrorMessage(err, "Error al cargar las materias"));
        } finally {
            if (seq === requestSeq.current) setLoading(false);
        }
    }, [debouncedSearch, academicStageId, page, pageSize]);

    useEffect(() => {
        load();
    }, [load]);

    const removeSubject = async (subjectId: string) => {
        const { schoolId } = getOrgConfig();
        await deleteSubject({ schoolId, subjectId });
        await load();
    };

    return {
        subjects,
        search,
        setSearch,
        clearSearch,
        academicStageId,
        setAcademicStageId: changeAcademicStage,
        page,
        setPage,
        pageSize,
        setPageSize: changePageSize,
        totalPages,
        hasFilters: !!(debouncedSearch || academicStageId),
        loading,
        error,
        removeSubject,
        reload: load,
    };
};
