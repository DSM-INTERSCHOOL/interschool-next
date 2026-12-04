import { useEffect, useState } from "react";

import { TermRead } from "@/interfaces/ITerm";
import { getOrgConfig } from "@/lib/orgConfig";
import { getTerms } from "@/services/term.service";

import { formatDateTime, nowText } from "../../terms/constants";

// Why grades can't be captured in the term now (null: they can): its dates
// alone say it (there's no status set by hand).
export const termClosedReason = (term: TermRead | null): string | null => {
    if (!term) return null;
    const now = nowText();
    if (term.opening_time && now < term.opening_time)
        return `La captura del periodo abre el ${formatDateTime(term.opening_time)}.`;
    if (term.closing_time && now > term.closing_time)
        return `La captura del periodo cerró el ${formatDateTime(term.closing_time)}.`;
    return null;
};

// The term's capture window: the full term and why it is closed, if it is.
export const useTermWindow = (academicYearId: string, academicStageId: string, termId: string) => {
    const [term, setTerm] = useState<TermRead | null>(null);

    useEffect(() => {
        setTerm(null);
        if (!academicYearId || !academicStageId || !termId) return;
        let cancelled = false;
        getTerms({ schoolId: getOrgConfig().schoolId, academicYearId, academicStageId })
            .then((terms) => !cancelled && setTerm(terms.find((t) => t.term_id === termId) ?? null))
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [academicYearId, academicStageId, termId]);

    return { term, closedReason: termClosedReason(term) };
};
