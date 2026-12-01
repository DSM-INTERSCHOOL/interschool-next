import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { GradeConfigRead } from "@/interfaces/IGradeConfig";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { deleteGradeConfig, getGradeConfigs } from "@/services/gradeConfig.service";

import { configStatuses } from "../lib/configForm";

// How specific its scope is (the stage alone first).
const narrowing = (config: GradeConfigRead) =>
    [config.academic_program_id, config.academic_modality_id, config.program_year_id].filter(Boolean).length;

// The configs of the selected stage ("" for all). Order: stage precedence
// (`stageOrder`), the stage-wide ones first, then by scope and newest date.
export const useGradeConfigs = (stageOrder: string[], initialStage = "") => {
    const [configs, setConfigs] = useState<GradeConfigRead[]>([]);
    const [academicStageId, setAcademicStageId] = useState(initialStage);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const requestSeq = useRef(0);

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        try {
            setLoading(true);
            setError(null);
            const data = await getGradeConfigs({ schoolId: getOrgConfig().schoolId, academicStageId });
            if (seq === requestSeq.current) setConfigs(data);
        } catch (err) {
            if (seq === requestSeq.current) setError(getApiErrorMessage(err, "Error al cargar las configuraciones"));
        } finally {
            if (seq === requestSeq.current) setLoading(false);
        }
    }, [academicStageId]);

    useEffect(() => {
        load();
    }, [load]);

    const statuses = useMemo(() => configStatuses(configs), [configs]);

    const rows = useMemo(() => {
        const rank = new Map(stageOrder.map((key, i) => [key, i]));
        const stageRank = (config: GradeConfigRead) => rank.get(config.academic_stage_id ?? "") ?? stageOrder.length;
        const scope = (config: GradeConfigRead) =>
            [config.academic_program_id, config.academic_modality_id, config.program_year_id]
                .map((value) => value ?? "")
                .join("|");
        return [...configs].sort(
            (a, b) =>
                stageRank(a) - stageRank(b) ||
                (a.academic_stage_id ?? "").localeCompare(b.academic_stage_id ?? "") ||
                narrowing(a) - narrowing(b) ||
                scope(a).localeCompare(scope(b), "es", { numeric: true }) ||
                (b.effective_date ?? "").localeCompare(a.effective_date ?? ""),
        );
    }, [configs, stageOrder]);

    const removeConfig = async (gradeConfigId: string) => {
        await deleteGradeConfig({ schoolId: getOrgConfig().schoolId, gradeConfigId });
        await load();
    };

    return { rows, statuses, academicStageId, setAcademicStageId, loading, error, removeConfig };
};
