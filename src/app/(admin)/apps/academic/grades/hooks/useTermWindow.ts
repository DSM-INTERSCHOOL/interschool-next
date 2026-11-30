import { useEffect, useState } from "react";

import { TermRead } from "@/interfaces/ITerm";
import { getOrgConfig } from "@/lib/orgConfig";
import { getTerms } from "@/services/term.service";

import { formatDateTime } from "../../terms/constants";

// "YYYY-MM-DD HH:MM:SS" in local time, the format terms store.
const nowText = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
};

// Why grades can't be captured in the term now (null: they can).
export const termClosedReason = (term: TermRead | null): string | null => {
    if (!term) return null;
    if (term.status === "CERRADO") return "El periodo está cerrado.";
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
