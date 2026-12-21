import { useEffect, useState } from "react";

import { CourseRead } from "@/interfaces/ICourse";
import { CurriculumRead } from "@/interfaces/ICurriculum";
import { GradeConfigRead } from "@/interfaces/IGradeConfig";
import { TermRead } from "@/interfaces/ITerm";
import { getOrgConfig } from "@/lib/orgConfig";
import { getCourse } from "@/services/course.service";
import { getCurriculum } from "@/services/curriculum.service";
import { getCourseGradeConfigs, getCurriculumGradeConfigs, getGradeConfigs } from "@/services/gradeConfig.service";
import { getTerms } from "@/services/term.service";

import { PlanScope } from "../lib/configForm";

// The terms and configs of a stage, to tell which terms a config reaches.
// For a curriculum's config (`curriculumId`): the curriculum, the terms of
// its stage and its versions (`plan`); likewise for a root course's config
// (`courseId`, the terms of its stage and year). Not found or failing: none
// (the warning is only a help).
export const useStageCoverage = (academicStageId: string, curriculumId = "", courseId = "") => {
    const [terms, setTerms] = useState<TermRead[]>([]);
    const [configs, setConfigs] = useState<GradeConfigRead[]>([]);
    const [curriculum, setCurriculum] = useState<CurriculumRead | null>(null);
    const [course, setCourse] = useState<CourseRead | null>(null);
    const [plan, setPlan] = useState<PlanScope | null>(null);

    useEffect(() => {
        setTerms([]);
        setConfigs([]);
        setCurriculum(null);
        setCourse(null);
        setPlan(null);
        let cancelled = false;
        const { schoolId } = getOrgConfig();
        if (courseId) {
            Promise.all([getCourse({ schoolId, courseId }), getCourseGradeConfigs({ schoolId, courseId })])
                .then(async ([courseData, courseConfigs]) => {
                    if (cancelled) return;
                    setCourse(courseData);
                    setPlan({
                        academic_stage_id: courseData.academic_stage_id,
                        academic_program_id: courseData.academic_program_id || null,
                        academic_year_id: courseData.academic_year_id,
                        configs: courseConfigs.own,
                    });
                    // the terms its group takes (its campus's own, or the general ones)
                    const stageTerms = await getTerms({
                        schoolId,
                        academicStageId: courseData.academic_stage_id,
                        groupId: courseData.group_id,
                    });
                    if (!cancelled) setTerms(stageTerms);
                })
                .catch(() => undefined);
        } else if (curriculumId) {
            Promise.all([
                getCurriculum({ schoolId, curriculumId }),
                getCurriculumGradeConfigs({ schoolId, curriculumId }),
            ])
                .then(async ([curriculumData, planConfigs]) => {
                    if (cancelled) return;
                    setCurriculum(curriculumData);
                    setPlan({
                        academic_stage_id: curriculumData.academic_stage_id,
                        academic_program_id: curriculumData.academic_program_id || null,
                        configs: planConfigs.own,
                    });
                    const stageTerms = await getTerms({ schoolId, academicStageId: curriculumData.academic_stage_id });
                    if (!cancelled) setTerms(stageTerms);
                })
                .catch(() => undefined);
        } else if (academicStageId) {
            Promise.allSettled([
                getTerms({ schoolId, academicStageId }),
                getGradeConfigs({ schoolId, academicStageId }),
            ]).then(([termRes, configRes]) => {
                if (cancelled) return;
                if (termRes.status === "fulfilled") setTerms(termRes.value);
                if (configRes.status === "fulfilled") setConfigs(configRes.value);
            });
        }
        return () => {
            cancelled = true;
        };
    }, [academicStageId, curriculumId, courseId]);

    return { terms, configs, curriculum, course, plan };
};
