import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { SubjectRead } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getAllCurriculums } from "@/services/curriculum.service";
import { getAllCurriculumSubjects } from "@/services/curriculumSubject.service";
import { deleteSubject, getSubjects } from "@/services/subject.service";

const ALL = 5000;

export interface SubjectRow {
    subject: SubjectRead;
    depth: number;
    childCount: number;
    expanded: boolean;
}

// Catalog subjects have no hierarchy of their own; which subject is a
// sub-subject of which comes from the curriculums (each sub-subject has a
// single parent across all of them). `sequence` is its order in the plan.
interface ParentLink {
    parentId: string;
    sequence: number;
}

const loadParentLinks = async (schoolId: string | number | null): Promise<Map<string, ParentLink>> => {
    const curriculums = await getAllCurriculums({ schoolId });
    const trees = await Promise.all(
        curriculums.map((curriculum) =>
            getAllCurriculumSubjects({ schoolId, curriculumId: String(curriculum.curriculum_id) }),
        ),
    );
    const links = new Map<string, ParentLink>();
    trees.flat().forEach((node) =>
        node.child_curriculum_subjects?.forEach(({ child_curriculum_subject: child }) => {
            if (!links.has(child.subject_id))
                links.set(child.subject_id, { parentId: node.subject_id, sequence: child.sequence ?? 0 });
        }),
    );
    return links;
};

const matches = (subject: SubjectRead, term: string) =>
    subject.subject_id.toLowerCase().includes(term) ||
    subject.subject_name.toLowerCase().includes(term) ||
    (subject.label ?? "").toLowerCase().includes(term);

// Names often carry stray spaces and mixed accents ("AREA " / "ÁREA").
const byName = (a: SubjectRead, b: SubjectRead) =>
    a.subject_name.trim().localeCompare(b.subject_name.trim(), "es", { sensitivity: "base" }) ||
    a.subject_id.localeCompare(b.subject_id, "es", { numeric: true });

// Loads the whole catalog once and filters, sorts and pages it here, so that
// sub-subjects stay with their parent. Order: academic stage precedence
// (`stageOrder`, the stage keys as the core API sorts them), then name.
export const useSubjects = (stageOrder: string[]) => {
    const [subjects, setSubjects] = useState<SubjectRead[]>([]);
    const [parentLinks, setParentLinks] = useState<Map<string, ParentLink>>(new Map());
    const [hierarchyError, setHierarchyError] = useState(false);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState("");
    const [academicStageId, setAcademicStageId] = useState("");
    const [subjectType, setSubjectType] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const requestSeq = useRef(0);

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const [subjectPage, links] = await Promise.all([
                getSubjects({ schoolId, page: 1, perPage: ALL }),
                // Without the hierarchy the list still works, just flat.
                loadParentLinks(schoolId).catch(() => null),
            ]);
            if (seq !== requestSeq.current) return;
            setSubjects(subjectPage.data);
            setParentLinks(links ?? new Map());
            setHierarchyError(links === null);
        } catch (err) {
            if (seq !== requestSeq.current) return;
            setError(getApiErrorMessage(err, "Error al cargar las materias"));
        } finally {
            if (seq === requestSeq.current) setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const { roots, childrenOf } = useMemo(() => {
        const ids = new Set(subjects.map((subject) => subject.subject_id));
        const children = new Map<string, SubjectRead[]>();
        const topLevel: SubjectRead[] = [];
        subjects.forEach((subject) => {
            const link = parentLinks.get(subject.subject_id);
            if (link && ids.has(link.parentId)) {
                children.set(link.parentId, [...(children.get(link.parentId) ?? []), subject]);
            } else {
                topLevel.push(subject);
            }
        });
        const sequenceOf = (subject: SubjectRead) => parentLinks.get(subject.subject_id)?.sequence ?? 0;
        children.forEach((list) => list.sort((a, b) => sequenceOf(a) - sequenceOf(b) || byName(a, b)));

        const rank = new Map(stageOrder.map((key, i) => [key, i]));
        const stageRank = (subject: SubjectRead) => rank.get(subject.academic_stage_id) ?? stageOrder.length;
        topLevel.sort(
            (a, b) =>
                stageRank(a) - stageRank(b) || a.academic_stage_id.localeCompare(b.academic_stage_id) || byName(a, b),
        );
        return { roots: topLevel, childrenOf: (id: string) => children.get(id) ?? [] };
    }, [subjects, parentLinks, stageOrder]);

    const term = search.trim().toLowerCase();
    // Search and type apply to every subject in the tree; a branch stays
    // when any subject in it passes both.
    const filtering = !!term || !!subjectType;

    const { isMatch, branchMatches } = useMemo(() => {
        const isMatch = (subject: SubjectRead) =>
            (!term || matches(subject, term)) && (!subjectType || subject.subject_type === subjectType);
        const branchMatches = (subject: SubjectRead): boolean =>
            isMatch(subject) || childrenOf(subject.subject_id).some(branchMatches);
        return { isMatch, branchMatches };
    }, [term, subjectType, childrenOf]);

    const visibleRoots = useMemo(
        () =>
            roots.filter(
                (root) =>
                    (!academicStageId || root.academic_stage_id === academicStageId) &&
                    (!filtering || branchMatches(root)),
            ),
        [roots, branchMatches, filtering, academicStageId],
    );

    const totalPages = Math.max(1, Math.ceil(visibleRoots.length / pageSize));
    const currentPage = Math.min(page, totalPages);

    // Pages hold whole groups: a subject and all its sub-subjects.
    const rows = useMemo(() => {
        const out: SubjectRow[] = [];
        const walk = (subject: SubjectRead, depth: number, inMatch: boolean) => {
            if (filtering && !inMatch && !branchMatches(subject)) return;
            const children = childrenOf(subject.subject_id);
            // While filtering, open the path down to deeper matches.
            const leadsToMatch = filtering && !inMatch && children.some(branchMatches);
            const isOpen = leadsToMatch || expanded.has(subject.subject_id);
            out.push({ subject, depth, childCount: children.length, expanded: isOpen });
            if (!isOpen) return;
            const childInMatch = inMatch || (filtering && isMatch(subject));
            children.forEach((child) => walk(child, depth + 1, childInMatch));
        };

        visibleRoots
            .slice((currentPage - 1) * pageSize, currentPage * pageSize)
            .forEach((root) => walk(root, 0, false));
        return out;
    }, [visibleRoots, childrenOf, isMatch, branchMatches, filtering, expanded, currentPage, pageSize]);

    const toggle = (subjectId: string) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(subjectId)) next.delete(subjectId);
            else next.add(subjectId);
            return next;
        });

    const expandAll = () =>
        setExpanded(new Set(subjects.map((s) => s.subject_id).filter((id) => childrenOf(id).length > 0)));
    const collapseAll = () => setExpanded(new Set());

    const changeSearch = (value: string) => {
        setSearch(value);
        setPage(1);
    };

    const clearSearch = () => changeSearch("");

    const changeAcademicStage = (value: string) => {
        setAcademicStageId(value);
        setPage(1);
    };

    const changeSubjectType = (value: string) => {
        setSubjectType(value);
        setPage(1);
    };

    const changePageSize = (value: number) => {
        setPageSize(value);
        setPage(1);
    };

    const removeSubject = async (subjectId: string) => {
        const { schoolId } = getOrgConfig();
        await deleteSubject({ schoolId, subjectId });
        await load();
    };

    return {
        subjects,
        rows,
        totalCount: visibleRoots.length,
        hierarchyError,
        search,
        setSearch: changeSearch,
        clearSearch,
        academicStageId,
        setAcademicStageId: changeAcademicStage,
        subjectType,
        setSubjectType: changeSubjectType,
        page: currentPage,
        setPage,
        pageSize,
        setPageSize: changePageSize,
        totalPages,
        hasFilters: filtering || !!academicStageId,
        toggle,
        expandAll,
        collapseAll,
        loading,
        error,
        removeSubject,
        reload: load,
    };
};
