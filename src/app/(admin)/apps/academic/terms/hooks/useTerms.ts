import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { TermKey, TermRead } from "@/interfaces/ITerm";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { deleteTerm, getTerms } from "@/services/term.service";

const matches = (term: TermRead, text: string) =>
    term.term_id.toLowerCase().includes(text) || (term.description ?? "").toLowerCase().includes(text);

// Terms of the selected year and stage (each may be "" for all) that the
// campus takes (`campusId`: its own of each stage and year, or the general
// ones where it has none; undefined: every campus's). Order: newest year,
// stage precedence (`stageOrder`), then the term key as a number.
export const useTerms = (stageOrder: string[], initialYear = "", initialStage = "", campusId?: string) => {
    const [terms, setTerms] = useState<TermRead[]>([]);
    const [academicYearId, setAcademicYearId] = useState(initialYear);
    const [academicStageId, setAcademicStageId] = useState(initialStage);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const requestSeq = useRef(0);

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        try {
            setLoading(true);
            setError(null);
            const data = await getTerms({
                schoolId: getOrgConfig().schoolId,
                academicYearId,
                academicStageId,
                campusId: campusId || undefined,
            });
            if (seq === requestSeq.current) setTerms(data);
        } catch (err) {
            if (seq === requestSeq.current) setError(getApiErrorMessage(err, "Error al cargar los periodos"));
        } finally {
            if (seq === requestSeq.current) setLoading(false);
        }
    }, [academicYearId, academicStageId, campusId]);

    useEffect(() => {
        load();
    }, [load]);

    const rows = useMemo(() => {
        const rank = new Map(stageOrder.map((key, i) => [key, i]));
        const stageRank = (term: TermRead) => rank.get(term.academic_stage_id) ?? stageOrder.length;
        const text = search.trim().toLowerCase();
        return terms
            .filter((term) => !text || matches(term, text))
            .sort(
                (a, b) =>
                    b.academic_year_id.localeCompare(a.academic_year_id) ||
                    stageRank(a) - stageRank(b) ||
                    a.academic_stage_id.localeCompare(b.academic_stage_id) ||
                    a.term_id.localeCompare(b.term_id, "es", { numeric: true }),
            );
    }, [terms, search, stageOrder]);

    const removeTerm = async (key: TermKey) => {
        await deleteTerm({ schoolId: getOrgConfig().schoolId, ...key });
        await load();
    };

    return {
        terms,
        rows,
        academicYearId,
        setAcademicYearId,
        academicStageId,
        setAcademicStageId,
        search,
        setSearch,
        hasFilters: !!search.trim() || !!academicYearId || !!academicStageId,
        loading,
        error,
        removeTerm,
        reload: load,
    };
};
