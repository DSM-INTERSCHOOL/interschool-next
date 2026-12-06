import { useEffect, useMemo, useState } from "react";

import { CatalogItem } from "@/interfaces/IAcademicCatalog";
import { AcademicStageKey } from "@/interfaces/IAcademicStage";
import { getOrgConfig } from "@/lib/orgConfig";
import { getAcademicModalities } from "@/services/academic-modality.service";
import { getAcademicPrograms } from "@/services/academic-program.service";
import { getAcademicStagesByPrecedence } from "@/services/academic-stage.service";
import { getAllCatalogItems } from "@/services/academicCatalog.service";

import { inCampus } from "./useCampuses";

export interface SelectOption {
    value: string;
    label: string;
}

// The campuses (planteles) of a stage, program or modality.
interface WithCampuses {
    campusIds?: number[];
}

// Core programs/modalities, keyed the way course-graph stores them: by key,
// with the parent's key so forms can filter by the selected stage/program.
export interface ProgramOption extends SelectOption {
    stageKey?: string;
}

export interface ModalityOption extends SelectOption {
    programKey?: string;
}

// Used when the core API (academic stages) isn't reachable, so forms and
// filters still work with the keys the course-graph data uses.
const FALLBACK_STAGES: SelectOption[] = [
    { value: AcademicStageKey.FID, label: "FID" },
    { value: AcademicStageKey.DAYCARE, label: "DAYCARE" },
    { value: AcademicStageKey.MATERNAL, label: "MATERNAL" },
    { value: AcademicStageKey.KINDER, label: "KINDER" },
    { value: AcademicStageKey.PRIMARIA, label: "PRIMARIA" },
    { value: AcademicStageKey.SECUNDARIA, label: "SECUNDARIA" },
    { value: AcademicStageKey.BACHILLERATO, label: "BACHILLERATO" },
];

const toOptions = (items: CatalogItem[]): SelectOption[] =>
    items.map((item) => ({ value: item.id, label: item.name || item.id }));

const settledOr = <T>(result: PromiseSettledResult<T>, fallback: T): T =>
    result.status === "fulfilled" ? result.value : fallback;

// Dropdown options shared by the academic screens: academic stages, programs
// and modalities (core API) plus academies, categories, departments and
// faculties (course-graph). With `campusFilter` (a filter screen's campus,
// see useCampusSelection) only the stages, programs and modalities of that
// campus ("": none chosen yet, nothing); without it, every one (forms).
export const useAcademicOptions = (campusFilter?: string) => {
    const [allStages, setStages] = useState<(SelectOption & WithCampuses)[]>(FALLBACK_STAGES);
    const [academies, setAcademies] = useState<SelectOption[]>([]);
    const [categories, setCategories] = useState<SelectOption[]>([]);
    const [departments, setDepartments] = useState<SelectOption[]>([]);
    const [faculties, setFaculties] = useState<SelectOption[]>([]);
    const [allPrograms, setPrograms] = useState<(ProgramOption & WithCampuses)[]>([]);
    const [allModalities, setModalities] = useState<(ModalityOption & WithCampuses)[]>([]);
    const [stagesFromCore, setStagesFromCore] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            const { schoolId } = getOrgConfig();
            const [stageRes, programRes, modalityRes, academyRes, categoryRes, departmentRes, facultyRes] =
                await Promise.allSettled([
                    getAcademicStagesByPrecedence(),
                    getAcademicPrograms(),
                    getAcademicModalities(),
                    getAllCatalogItems({ schoolId, catalog: "academies" }),
                    getAllCatalogItems({ schoolId, catalog: "categories" }),
                    getAllCatalogItems({ schoolId, catalog: "departments" }),
                    getAllCatalogItems({ schoolId, catalog: "faculties" }),
                ]);
            if (stageRes.status === "fulfilled" && stageRes.value.length > 0) {
                setStages(
                    stageRes.value.map((stage) => ({
                        value: stage.academic_stage_key,
                        label: stage.description,
                        campusIds: stage.campus_ids,
                    })),
                );
                setStagesFromCore(true);
            }
            const stageKeyById = new Map(settledOr(stageRes, []).map((stage) => [stage.id, stage.academic_stage_key]));
            const programList = settledOr(programRes, []);
            const programKeyById = new Map(programList.map((program) => [program.id, program.academic_program_key]));
            setPrograms(
                programList.map((program) => ({
                    value: program.academic_program_key,
                    label: program.description || program.academic_program_key,
                    stageKey: stageKeyById.get(program.academic_stage_id),
                    campusIds: program.campus_ids,
                })),
            );
            setModalities(
                settledOr(modalityRes, []).map((modality) => ({
                    value: modality.academic_modality_key,
                    label: modality.description || modality.academic_modality_key,
                    programKey: programKeyById.get(modality.academic_program_id),
                    campusIds: modality.campus_ids,
                })),
            );
            setAcademies(toOptions(settledOr(academyRes, [])));
            setCategories(toOptions(settledOr(categoryRes, [])));
            setDepartments(toOptions(settledOr(departmentRes, [])));
            setFaculties(toOptions(settledOr(facultyRes, [])));
            setLoading(false);
        };
        load();
    }, []);

    // (the fallback stages, with no campuses, aren't narrowed)
    const stages = useMemo(
        () => (stagesFromCore ? allStages.filter((stage) => inCampus(stage.campusIds, campusFilter)) : allStages),
        [allStages, stagesFromCore, campusFilter],
    );
    const programs = useMemo(
        () => allPrograms.filter((program) => inCampus(program.campusIds, campusFilter)),
        [allPrograms, campusFilter],
    );
    const modalities = useMemo(
        () => allModalities.filter((modality) => inCampus(modality.campusIds, campusFilter)),
        [allModalities, campusFilter],
    );

    // (labels of any stage or program, also of another campus)
    const stageLabel = (key?: string | null) =>
        key ? (allStages.find((stage) => stage.value === key)?.label ?? key) : "—";

    const programLabel = (key?: string | null) =>
        key ? (allPrograms.find((program) => program.value === key)?.label ?? key) : "—";

    return {
        stages,
        stagesFromCore,
        programs,
        modalities,
        academies,
        categories,
        departments,
        faculties,
        stageLabel,
        programLabel,
        loading,
    };
};

// Keeps a stored value selectable even when it isn't in the loaded options
// (e.g. a subject pointing to a faculty that no longer exists).
export const withCurrentValue = (options: SelectOption[], value?: string | null): SelectOption[] =>
    value && !options.some((option) => option.value === value)
        ? [...options, { value, label: `${value} (no encontrado)` }]
        : options;
