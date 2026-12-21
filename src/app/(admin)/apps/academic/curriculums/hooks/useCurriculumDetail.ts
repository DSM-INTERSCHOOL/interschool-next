import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CurriculumRead } from "@/interfaces/ICurriculum";
import { CurriculumSubjectRead, CurriculumSubjectRelationData } from "@/interfaces/ICurriculumSubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getCurriculum } from "@/services/curriculum.service";
import {
    deleteCurriculumSubject,
    disassociateChildSubject,
    getAllCurriculumSubjects,
} from "@/services/curriculumSubject.service";

export interface TreeRow {
    node: CurriculumSubjectRead;
    depth: number;
    parent: CurriculumSubjectRead | null;
    relation: CurriculumSubjectRelationData | null;
    hasChildren: boolean;
    expanded: boolean;
}

const childrenOf = (node: CurriculumSubjectRead) => node.child_curriculum_subjects ?? [];

const bySequence = (a: CurriculumSubjectRead, b: CurriculumSubjectRead) =>
    Number(a.program_year_id) - Number(b.program_year_id) ||
    a.program_year_id.localeCompare(b.program_year_id) ||
    (a.sequence ?? 0) - (b.sequence ?? 0) ||
    a.subject_name.localeCompare(b.subject_name);

const matches = (node: CurriculumSubjectRead, term: string) =>
    node.subject_id.toLowerCase().includes(term) ||
    node.subject_name.toLowerCase().includes(term) ||
    (node.label ?? "").toLowerCase().includes(term);

export const useCurriculumDetail = (curriculumId: string) => {
    const [curriculum, setCurriculum] = useState<CurriculumRead | null>(null);
    const [nodes, setNodes] = useState<CurriculumSubjectRead[]>([]);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState("");
    const [programYear, setProgramYear] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const requestSeq = useRef(0);

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const [curriculumData, subjects] = await Promise.all([
                getCurriculum({ schoolId, curriculumId }),
                getAllCurriculumSubjects({ schoolId, curriculumId }),
            ]);
            if (seq !== requestSeq.current) return;
            setCurriculum(curriculumData);
            setNodes(subjects);
        } catch (err) {
            if (seq !== requestSeq.current) return;
            setError(getApiErrorMessage(err, "Error al cargar el plan de estudios"));
        } finally {
            if (seq === requestSeq.current) setLoading(false);
        }
    }, [curriculumId]);

    useEffect(() => {
        load();
    }, [load]);

    // Every node comes back at the top level, with its children nested;
    // the roots of the tree are the nodes nobody lists as a child.
    const roots = useMemo(() => {
        const childIds = new Set(
            nodes.flatMap((node) => childrenOf(node).map((child) => child.child_curriculum_subject.subject_id)),
        );
        return nodes.filter((node) => !childIds.has(node.subject_id)).sort(bySequence);
    }, [nodes]);

    const programYears = useMemo(
        () =>
            Array.from(new Set(nodes.map((node) => node.program_year_id).filter(Boolean))).sort(
                (a, b) => Number(a) - Number(b) || a.localeCompare(b),
            ),
        [nodes],
    );

    const term = search.trim().toLowerCase();

    const rows = useMemo(() => {
        const out: TreeRow[] = [];
        // While searching, keep a branch if any node in it matches and open it.
        const branchMatches = (node: CurriculumSubjectRead): boolean =>
            matches(node, term) || childrenOf(node).some((child) => branchMatches(child.child_curriculum_subject));

        // `inMatch`: an ancestor matched, so the whole branch is shown.
        const walk = (
            node: CurriculumSubjectRead,
            depth: number,
            parent: CurriculumSubjectRead | null,
            relation: CurriculumSubjectRelationData | null,
            inMatch: boolean,
        ) => {
            if (term && !inMatch && !branchMatches(node)) return;
            const children = childrenOf(node);
            // Open the path down to matches found deeper in the branch.
            const leadsToMatch =
                !!term && !inMatch && children.some((child) => branchMatches(child.child_curriculum_subject));
            const isOpen = leadsToMatch || expanded.has(node.subject_id);
            out.push({ node, depth, parent, relation, hasChildren: children.length > 0, expanded: isOpen });
            if (!isOpen) return;
            const childInMatch = inMatch || (!!term && matches(node, term));
            [...children]
                .sort((a, b) => bySequence(a.child_curriculum_subject, b.child_curriculum_subject))
                .forEach((child) =>
                    walk(child.child_curriculum_subject, depth + 1, node, child.relationship_data, childInMatch),
                );
        };

        roots
            .filter((root) => !programYear || root.program_year_id === programYear)
            .forEach((root) => walk(root, 0, null, null, false));
        return out;
    }, [roots, expanded, term, programYear]);

    const toggle = (subjectId: string) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(subjectId)) next.delete(subjectId);
            else next.add(subjectId);
            return next;
        });

    const expandAll = () =>
        setExpanded(new Set(nodes.filter((node) => childrenOf(node).length > 0).map((node) => node.subject_id)));
    const collapseAll = () => setExpanded(new Set());

    const removeSubject = async (subjectId: string, propagate: boolean) => {
        const { schoolId } = getOrgConfig();
        await deleteCurriculumSubject({ schoolId, curriculumId, subjectId, propagate });
        await load();
    };

    const disassociate = async (parentId: string, childSubjectId: string, propagate: boolean) => {
        const { schoolId } = getOrgConfig();
        await disassociateChildSubject({ schoolId, curriculumId, subjectId: parentId, childSubjectId, propagate });
        await load();
    };

    return {
        curriculum,
        nodes,
        rows,
        rootCount: roots.length,
        programYears,
        search,
        setSearch,
        programYear,
        setProgramYear,
        hasFilters: !!term || !!programYear,
        toggle,
        expandAll,
        collapseAll,
        loading,
        error,
        reload: load,
        removeSubject,
        disassociate,
    };
};
