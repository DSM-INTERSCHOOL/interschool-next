import { useEffect, useState } from "react";

import { GradeConfigRead } from "@/interfaces/IGradeConfig";
import { TermRead } from "@/interfaces/ITerm";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGradeConfigs } from "@/services/gradeConfig.service";
import { getTerms } from "@/services/term.service";

// The terms and configs of a stage, to tell which terms a config reaches.
// Not found or failing: none (the warning is only a help).
export const useStageCoverage = (academicStageId: string) => {
    const [terms, setTerms] = useState<TermRead[]>([]);
    const [configs, setConfigs] = useState<GradeConfigRead[]>([]);

    useEffect(() => {
        setTerms([]);
        setConfigs([]);
        if (!academicStageId) return;
        let cancelled = false;
        const { schoolId } = getOrgConfig();
        Promise.allSettled([
            getTerms({ schoolId, academicStageId }),
            getGradeConfigs({ schoolId, academicStageId }),
        ]).then(([termRes, configRes]) => {
            if (cancelled) return;
            if (termRes.status === "fulfilled") setTerms(termRes.value);
            if (configRes.status === "fulfilled") setConfigs(configRes.value);
        });
        return () => {
            cancelled = true;
        };
    }, [academicStageId]);

    return { terms, configs };
};
