import { useEffect, useMemo, useState } from "react";

import { IAcademicGroup } from "@/interfaces/IAcademicGroup";
import { CourseTreeNode } from "@/interfaces/ICourse";
import { CurriculumRead } from "@/interfaces/ICurriculum";
import { CurriculumSubjectRead } from "@/interfaces/ICurriculumSubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getAllCurriculumSubjects } from "@/services/curriculumSubject.service";

interface GroupCurriculumArgs {
    group: IAcademicGroup | null | undefined;
    roots: CourseTreeNode[]; // the group's courses in the year
    curriculums: CurriculumRead[]; // the stage's curriculums
    programKeys: Map<number, string>; // core program id -> key
    modalityKeys: Map<number, string>; // core modality id -> key
    enabled: boolean; // load only while a form needs it
}

// The curriculum a group follows, or null when it has none (the group then
// works from the subject catalog):
//   1. the curriculum of the group's existing courses;
//   2. otherwise, the active curriculum of the group's stage that fits its
//      program and modality (a curriculum without them fits any).
export const resolveGroupCurriculum = ({
    group,
    roots,
    curriculums,
    programKeys,
    modalityKeys,
}: Omit<GroupCurriculumArgs, "enabled">): CurriculumRead | null => {
    const fromCourses = roots.find((root) => root.curriculum_id != null)?.curriculum_id;
    if (fromCourses != null) {
        const curriculum = curriculums.find((option) => String(option.curriculum_id) === String(fromCourses));
        if (curriculum) return curriculum;
    }
    const programYear = group?.program_year;
    const programKey =
        programYear?.academic_program_id != null ? programKeys.get(programYear.academic_program_id) : null;
    const modalityKey =
        programYear?.academic_modality_id != null ? modalityKeys.get(programYear.academic_modality_id) : null;
    const fits = (curriculum: CurriculumRead) =>
        (!curriculum.academic_program_id || !programKey || curriculum.academic_program_id === programKey) &&
        (!curriculum.academic_modality_id || !modalityKey || curriculum.academic_modality_id === modalityKey);
    const active = curriculums.filter((curriculum) => curriculum.status === "ACTIVO" && fits(curriculum));
    // The most specific one: matching program and modality first.
    const specificity = (curriculum: CurriculumRead) =>
        Number(!!curriculum.academic_program_id) + Number(!!curriculum.academic_modality_id);
    return active.sort((a, b) => specificity(b) - specificity(a))[0] ?? null;
};

// The group's curriculum and its subjects (every node, children nested), for
// the forms that add courses. Loaded each time `enabled` turns on.
export const useGroupCurriculum = ({
    group,
    roots,
    curriculums,
    programKeys,
    modalityKeys,
    enabled,
}: GroupCurriculumArgs) => {
    const curriculum = useMemo(
        () => resolveGroupCurriculum({ group, roots, curriculums, programKeys, modalityKeys }),
        [group, roots, curriculums, programKeys, modalityKeys],
    );
    const curriculumId = curriculum?.curriculum_id;
    const [nodes, setNodes] = useState<CurriculumSubjectRead[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setNodes([]);
        setError(null);
        if (!enabled || !curriculumId) return;
        let cancelled = false;
        setLoading(true);
        getAllCurriculumSubjects({ schoolId: getOrgConfig().schoolId, curriculumId })
            .then((data) => !cancelled && setNodes(data))
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar el plan de estudios")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [enabled, curriculumId]);

    return { curriculum, nodes, loading, error };
};

export type GroupCurriculum = ReturnType<typeof useGroupCurriculum>;
