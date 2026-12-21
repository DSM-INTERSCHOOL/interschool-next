import { useCallback, useEffect, useState } from "react";

import { CurriculumRead } from "@/interfaces/ICurriculum";
import { SubjectRead } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getAllCurriculums } from "@/services/curriculum.service";
import { getSubjects } from "@/services/subject.service";

// Subjects and curriculums of an academic stage, for the course forms. Loaded
// each time `enabled` turns on (a form opens), so changes made elsewhere (e.g.
// in the subject catalog) show up without reloading the page.
export const useStageCatalog = (stageKey: string | undefined, enabled: boolean) => {
    const [subjects, setSubjects] = useState<SubjectRead[]>([]);
    const [curriculums, setCurriculums] = useState<CurriculumRead[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!enabled || !stageKey) return;
        let cancelled = false;
        const load = async () => {
            try {
                setLoading(true);
                setError(null);
                const { schoolId } = getOrgConfig();
                const [subjectPage, allCurriculums] = await Promise.all([
                    getSubjects({ schoolId, page: 1, perPage: 5000, academicStageId: stageKey }),
                    getAllCurriculums({ schoolId }),
                ]);
                if (cancelled) return;
                setSubjects(
                    subjectPage.data.sort((a, b) =>
                        a.subject_name.trim().localeCompare(b.subject_name.trim(), "es", { sensitivity: "base" }),
                    ),
                );
                setCurriculums(allCurriculums.filter((curriculum) => curriculum.academic_stage_id === stageKey));
            } catch (err) {
                if (!cancelled) setError(getApiErrorMessage(err, "Error al cargar las materias del nivel"));
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [enabled, stageKey]);

    // A subject created from a form (e.g. while adding sub-courses).
    const addSubject = useCallback(
        (subject: SubjectRead) =>
            setSubjects((prev) =>
                [...prev.filter((other) => other.subject_id !== subject.subject_id), subject].sort((a, b) =>
                    a.subject_name.trim().localeCompare(b.subject_name.trim(), "es", { sensitivity: "base" }),
                ),
            ),
        [],
    );

    return { subjects, curriculums, loading, error, addSubject };
};
