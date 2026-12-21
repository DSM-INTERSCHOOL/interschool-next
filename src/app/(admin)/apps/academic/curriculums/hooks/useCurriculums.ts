import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CurriculumRead } from "@/interfaces/ICurriculum";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { deleteCurriculum, getAllCurriculums } from "@/services/curriculum.service";

// Loads every curriculum of the school (there are only a few) and filters
// by name/ID and academic stage on the client.
export const useCurriculums = () => {
    const [curriculums, setCurriculums] = useState<CurriculumRead[]>([]);
    const [search, setSearch] = useState("");
    const [academicStageId, setAcademicStageId] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const requestSeq = useRef(0);

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const data = await getAllCurriculums({ schoolId });
            if (seq !== requestSeq.current) return;
            setCurriculums(
                [...data].sort(
                    (a, b) =>
                        a.academic_stage_id.localeCompare(b.academic_stage_id) ||
                        a.curriculum_name.localeCompare(b.curriculum_name),
                ),
            );
        } catch (err) {
            if (seq !== requestSeq.current) return;
            setError(getApiErrorMessage(err, "Error al cargar los planes de estudio"));
        } finally {
            if (seq === requestSeq.current) setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        return curriculums.filter(
            (curriculum) =>
                (!academicStageId || curriculum.academic_stage_id === academicStageId) &&
                (!term ||
                    curriculum.curriculum_id.toLowerCase().includes(term) ||
                    curriculum.curriculum_name.toLowerCase().includes(term)),
        );
    }, [curriculums, search, academicStageId]);

    const removeCurriculum = async (curriculumId: string) => {
        const { schoolId } = getOrgConfig();
        await deleteCurriculum({ schoolId, curriculumId });
        await load();
    };

    return {
        curriculums: filtered,
        totalCount: curriculums.length,
        search,
        setSearch,
        academicStageId,
        setAcademicStageId,
        hasFilters: !!search.trim() || !!academicStageId,
        loading,
        error,
        removeCurriculum,
    };
};
