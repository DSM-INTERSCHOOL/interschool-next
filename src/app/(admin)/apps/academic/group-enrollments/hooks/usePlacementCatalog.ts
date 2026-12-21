import { useEffect, useState } from "react";

import { IAcademicModality } from "@/interfaces/IAcademicModality";
import { IAcademicProgram } from "@/interfaces/IAcademicProgram";
import { IAcademicStage } from "@/interfaces/IAcademicStage";
import { IProgramYear } from "@/interfaces/IProgramYear";
import { getAcademicModalities } from "@/services/academic-modality.service";
import { getAcademicPrograms } from "@/services/academic-program.service";
import { getAcademicStagesByPrecedence } from "@/services/academic-stage.service";
import { CoreCampus, getCampuses } from "@/services/group-student.service";
import { getProgramYears } from "@/services/program-year.service";

// Core catalogs a group enrollment points to (by id): stages, programs,
// modalities, program years (grades) and campuses. Groups come from
// useCoreGroups.
export const usePlacementCatalog = () => {
    const [stages, setStages] = useState<IAcademicStage[]>([]);
    const [programs, setPrograms] = useState<IAcademicProgram[]>([]);
    const [modalities, setModalities] = useState<IAcademicModality[]>([]);
    const [programYears, setProgramYears] = useState<IProgramYear[]>([]);
    const [campuses, setCampuses] = useState<CoreCampus[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        Promise.allSettled([
            getAcademicStagesByPrecedence(),
            getAcademicPrograms(),
            getAcademicModalities(),
            getProgramYears(),
            getCampuses(),
        ]).then(([stageRes, programRes, modalityRes, programYearRes, campusRes]) => {
            if (stageRes.status === "fulfilled") setStages(stageRes.value);
            if (programRes.status === "fulfilled") setPrograms(programRes.value);
            if (modalityRes.status === "fulfilled") setModalities(modalityRes.value);
            if (programYearRes.status === "fulfilled") setProgramYears(programYearRes.value);
            if (campusRes.status === "fulfilled") setCampuses(campusRes.value);
            const failed = [stageRes, programRes, modalityRes, programYearRes, campusRes].some(
                (result) => result.status === "rejected",
            );
            if (failed) setError("No se pudieron cargar algunos catálogos del sistema central");
            setLoading(false);
        });
    }, []);

    return { stages, programs, modalities, programYears, campuses, loading, error };
};

export type PlacementCatalog = ReturnType<typeof usePlacementCatalog>;
