"use client";

import { useCallback } from "react";

import { getOrgConfig } from "@/lib/orgConfig";
import { getCurriculumGradeConfigs } from "@/services/gradeConfig.service";

import { ScopedGradeConfig } from "../../grade-configs/components/ScopedGradeConfig";

// The grade config of a curriculum's courses: its own, or the general one of
// its stage, program and modality.
export function CurriculumGradeConfig({ curriculumId }: { curriculumId: string }) {
    const load = useCallback(async () => {
        const data = await getCurriculumGradeConfigs({ schoolId: getOrgConfig().schoolId, curriculumId });
        return { own: data.own, inherited: data.general, inheritedFrom: data.general ? ("GENERAL" as const) : null };
    }, [curriculumId]);

    return (
        <ScopedGradeConfig
            scope={{ curriculum: curriculumId }}
            noun="plan"
            load={load}
            description="Cómo se capturan, calculan y muestran las calificaciones de los cursos de este plan. Cada materia de un grupo puede tener además la suya."
        />
    );
}
