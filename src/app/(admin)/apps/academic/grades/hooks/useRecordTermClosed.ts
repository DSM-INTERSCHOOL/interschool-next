import { useEffect, useState } from "react";

import { TermRead } from "@/interfaces/ITerm";
import { getClosings } from "@/services/academicRecord.service";

// Whether the term (the one the group takes: its campus's own or the general
// one) is closed in the academic record (core): its closing time plus the
// grace days are past and no extension keeps it open. What is captured then
// doesn't reach the record by itself: it waits to be authorized in "Cierre de
// ciclo" (changes after the closing). The latest closing of the term says it.
export const useRecordTermClosed = (term: TermRead | null) => {
    const [closed, setClosed] = useState(false);
    const yearId = term?.academic_year_id ?? "";
    const stageId = term?.academic_stage_id ?? "";
    const campusId = term?.campus_id ?? "";
    const termId = term?.term_id ?? "";

    useEffect(() => {
        setClosed(false);
        if (!yearId || !termId) return;
        let cancelled = false;
        getClosings(yearId)
            .then((closings) => {
                const latest = closings
                    .filter(
                        (c) =>
                            c.term_id === termId &&
                            (c.academic_stage_id ?? "") === stageId &&
                            (c.campus_id ?? "") === campusId,
                    )
                    .sort((a, b) => a.id - b.id)
                    .pop();
                if (!cancelled) setClosed(latest?.status === "CERRADO");
            })
            // without the record's closings, no notice (the capture works the same)
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [yearId, stageId, campusId, termId]);

    return closed;
};
