import { useEffect, useState } from "react";

import { TermExtension, TermRead } from "@/interfaces/ITerm";
import { getOrgConfig } from "@/lib/orgConfig";
import { getPersonTermExtensions, getTerms } from "@/services/term.service";

import { formatDateTime, nowText } from "../../terms/constants";

// The term's closing time for the teacher in the course: the latest of the
// term's and of their extensions that apply to it (all their courses, or
// the course among them). And the extension that gives it, if one does.
export const effectiveClosing = (
    term: TermRead,
    extensions: TermExtension[],
    courseId: string,
): { closing: string | null | undefined; extension: TermExtension | null } => {
    let closing = term.closing_time;
    let extension: TermExtension | null = null;
    for (const candidate of extensions) {
        if (
            candidate.academic_year_id !== term.academic_year_id ||
            candidate.academic_stage_id !== term.academic_stage_id ||
            (candidate.campus_id ?? "") !== (term.campus_id ?? "") ||
            candidate.term_id !== term.term_id
        )
            continue;
        if (candidate.course_ids.length > 0 && !candidate.course_ids.includes(courseId)) continue;
        if (!closing || candidate.closing_time > closing) {
            closing = candidate.closing_time;
            extension = candidate;
        }
    }
    return { closing, extension };
};

// Why grades can't be captured in the term now (null: they can): its dates
// alone say it (there's no status set by hand), with the teacher's
// extension's closing time if they have one.
export const termClosedReason = (term: TermRead | null, closingTime?: string | null): string | null => {
    if (!term) return null;
    const now = nowText();
    const closing = closingTime ?? term.closing_time;
    if (term.opening_time && now < term.opening_time)
        return `La captura del periodo abre el ${formatDateTime(term.opening_time)}.`;
    if (closing && now > closing) return `La captura del periodo cerró el ${formatDateTime(closing)}.`;
    return null;
};

// The term's capture window: the full term (the one the group takes: its
// campus's own, or the general one) and why it is closed, if it is. For a
// teacher (personId) in a course, with their extensions: `extension` is the
// one that keeps it open past the term's closing.
export const useTermWindow = (
    academicYearId: string,
    academicStageId: string,
    termId: string,
    groupId: string,
    teacher?: { personId: string | null; courseId: string },
) => {
    const [term, setTerm] = useState<TermRead | null>(null);
    const [extensions, setExtensions] = useState<TermExtension[]>([]);
    const personId = teacher?.personId ?? null;

    useEffect(() => {
        setTerm(null);
        if (!academicYearId || !academicStageId || !termId || !groupId) return;
        let cancelled = false;
        getTerms({ schoolId: getOrgConfig().schoolId, academicYearId, academicStageId, groupId })
            .then((terms) => !cancelled && setTerm(terms.find((t) => t.term_id === termId) ?? null))
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [academicYearId, academicStageId, termId, groupId]);

    useEffect(() => {
        setExtensions([]);
        if (!personId || !academicYearId) return;
        let cancelled = false;
        getPersonTermExtensions({ schoolId: getOrgConfig().schoolId, personId, academicYearId })
            .then((data) => !cancelled && setExtensions(data))
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [personId, academicYearId]);

    const { closing, extension } = term
        ? effectiveClosing(term, extensions, teacher?.courseId ?? "")
        : { closing: null, extension: null };
    const closedReason = termClosedReason(term, closing);
    return { term, closedReason, extension: closedReason ? null : extension };
};
