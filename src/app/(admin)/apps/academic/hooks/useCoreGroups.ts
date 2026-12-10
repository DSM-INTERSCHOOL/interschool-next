import { useCallback, useEffect, useMemo, useState } from "react";

import { IAcademicGroup } from "@/interfaces/IAcademicGroup";
import { IAcademicModality } from "@/interfaces/IAcademicModality";
import { IAcademicProgram } from "@/interfaces/IAcademicProgram";
import { IAcademicYear } from "@/interfaces/IAcademicYear";
import { IProgramYear } from "@/interfaces/IProgramYear";
import { getAcademicGroups } from "@/services/academic-group.service";
import { getAcademicModalities } from "@/services/academic-modality.service";
import { getProgramYears } from "@/services/program-year.service";
import { getAcademicPrograms } from "@/services/academic-program.service";
import { getAcademicStagesByPrecedence } from "@/services/academic-stage.service";
import { getAllAcademicYears } from "@/services/academic-year.service";

import { compactYears } from "../lib/academicYears";
import { gradeAsks, gradeLabel, isGradeOf } from "../lib/grades";
import { SelectOption } from "./useAcademicOptions";
import { inCampus } from "./useCampuses";

// Academic years and groups live in the core API. Their keys ("2023",
// "SE1A") are the ones course-graph stores on courses and enrollments.

export interface YearOption extends SelectOption {
    id: number; // core id, needed by core endpoints that filter by year
}

const yearOption = (year: IAcademicYear): YearOption => ({
    id: year.id,
    value: year.academic_year_key,
    label:
        year.description && year.description !== year.academic_year_key
            ? `${year.academic_year_key} (${year.description})`
            : year.academic_year_key,
});

// The option that opens the whole list (only where past years are offered).
export const MORE_YEARS = "__more_years__";

// A short list of years (see lib/academicYears): the in-force ones (current
// and upcoming) up to MAX_YEARS or, with `includePast` (the screens that
// look back, like the reports), filled with the latest past ones and an
// option to see them all. `keep`: a year to offer even when it's left out
// (the one a link or an edited record brings). `defaultYear`: the one the
// screens open with (the oldest current one). `onYearChange(set)`: the
// select's onChange, opening the whole list when "Más ciclos…" is chosen.
export const useAcademicYearOptions = ({
    includePast = false,
    keep,
}: { includePast?: boolean; keep?: string } = {}) => {
    const [all, setAll] = useState<IAcademicYear[]>([]);
    const [expanded, setExpanded] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        getAllAcademicYears()
            .then(setAll)
            .catch(() => setError("No se pudieron cargar los ciclos escolares"));
    }, []);

    const compact = useMemo(() => compactYears(all, { includePast, keep }), [all, includePast, keep]);
    const years = useMemo<YearOption[]>(() => {
        if (includePast && expanded)
            return [...all].sort((a, b) => b.official_start_date.localeCompare(a.official_start_date)).map(yearOption);
        const options = compact.years.map(yearOption);
        return includePast && compact.hidden > 0
            ? [...options, { id: 0, value: MORE_YEARS, label: `Más ciclos… (${compact.hidden})` }]
            : options;
    }, [all, compact, includePast, expanded]);

    const onYearChange = useCallback(
        (set: (value: string) => void) => (value: string) => {
            if (value === MORE_YEARS) setExpanded(true);
            else set(value);
        },
        [],
    );

    return { years, defaultYear: compact.defaultKey, onYearChange, error };
};

export const useCoreGroups = () => {
    const [allGroups, setAllGroups] = useState<IAcademicGroup[]>([]);
    const [programNames, setProgramNames] = useState<Map<number, string>>(new Map());
    const [modalityNames, setModalityNames] = useState<Map<number, string>>(new Map());
    // Course-graph stores programs and modalities by key, not by core id.
    const [programKeys, setProgramKeys] = useState<Map<number, string>>(new Map());
    const [modalityKeys, setModalityKeys] = useState<Map<number, string>>(new Map());
    // The campuses (planteles) of each stage, program and modality (by core id).
    const [campusesOf, setCampusesOf] = useState<CampusesOf>(NO_CAMPUSES);
    // The catalogs themselves, for filters offered from them (not only from
    // the groups that exist).
    const [catalog, setCatalog] = useState<NarrowingCatalog>(NO_CATALOG);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        const [groupRes, programRes, modalityRes, stageRes, yearRes] = await Promise.allSettled([
            getAcademicGroups(),
            getAcademicPrograms(),
            getAcademicModalities(),
            getAcademicStagesByPrecedence(),
            getProgramYears(),
        ]);
        if (groupRes.status === "fulfilled") setAllGroups(groupRes.value);
        else setError("No se pudieron cargar los grupos");
        // Programs and modalities only give the labels; without them the
        // filters fall back to the ids.
        if (programRes.status === "fulfilled") {
            setProgramNames(new Map(programRes.value.map((p) => [p.id, p.description || p.academic_program_key])));
            setProgramKeys(new Map(programRes.value.map((p) => [p.id, p.academic_program_key])));
        }
        if (modalityRes.status === "fulfilled") {
            setModalityNames(new Map(modalityRes.value.map((m) => [m.id, m.description || m.academic_modality_key])));
            setModalityKeys(new Map(modalityRes.value.map((m) => [m.id, m.academic_modality_key])));
        }
        setCatalog({
            stageIds: new Map(
                stageRes.status === "fulfilled"
                    ? stageRes.value.map((stage) => [stage.academic_stage_key, stage.id])
                    : [],
            ),
            programs: programRes.status === "fulfilled" ? programRes.value : [],
            modalities: modalityRes.status === "fulfilled" ? modalityRes.value : [],
            programYears: yearRes.status === "fulfilled" ? yearRes.value : [],
        });
        setCampusesOf({
            stages: new Map(
                stageRes.status === "fulfilled" ? stageRes.value.map((stage) => [stage.id, stage.campus_ids]) : [],
            ),
            programs: new Map(
                programRes.status === "fulfilled"
                    ? programRes.value.map((program) => [program.id, program.campus_ids])
                    : [],
            ),
            modalities: new Map(
                modalityRes.status === "fulfilled"
                    ? modalityRes.value.map((modality) => [modality.id, modality.campus_ids])
                    : [],
            ),
            programYears: new Map(
                yearRes.status === "fulfilled" ? yearRes.value.map((year) => [year.id, year.campus_ids]) : [],
            ),
        });
        setLoading(false);
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    return {
        allGroups,
        programNames,
        modalityNames,
        programKeys,
        modalityKeys,
        campusesOf,
        catalog,
        loading,
        error,
        reload: load,
    };
};

interface CampusesOf {
    stages: Map<number, number[] | undefined>;
    programs: Map<number, number[] | undefined>;
    modalities: Map<number, number[] | undefined>;
    programYears: Map<number, number[] | undefined>;
}

interface NarrowingCatalog {
    stageIds: Map<string, number>; // stage key → core id
    programs: IAcademicProgram[];
    modalities: IAcademicModality[];
    programYears: IProgramYear[];
}

const NO_CATALOG: NarrowingCatalog = { stageIds: new Map(), programs: [], modalities: [], programYears: [] };

const NO_CAMPUSES: CampusesOf = {
    stages: new Map(),
    programs: new Map(),
    modalities: new Map(),
    programYears: new Map(),
};

export interface GroupNarrowing {
    programId: string;
    modalityId: string;
    programYearKey: string;
}

export const EMPTY_NARROWING: GroupNarrowing = { programId: "", modalityId: "", programYearKey: "" };

// Changing a narrowing filter clears the ones below it.
export const NARROWING_DEPENDENTS: Record<keyof GroupNarrowing, (keyof GroupNarrowing)[]> = {
    programId: ["modalityId", "programYearKey"],
    modalityId: ["programYearKey"],
    programYearKey: [],
};

const byLabel = (a: SelectOption, b: SelectOption) => a.label.localeCompare(b.label, "es", { numeric: true });

const uniqueOptions = (options: SelectOption[]) =>
    options.filter((option, i, list) => list.findIndex((o) => o.value === option.value) === i).sort(byLabel);

export const groupLabel = (group: IAcademicGroup) =>
    group.label && group.label !== group.academic_group_key
        ? `${group.academic_group_key} — ${group.label}`
        : group.academic_group_key;

// Program, modality and grade only narrow the group list. Each offers the
// values found in the groups that pass the filters above it; screens hide a
// filter with fewer than two values, since it would not narrow anything.
// An empty stage key means every stage. With `campusFilter` (the screen's
// campus, see useCampusSelection) only the groups in that campus whose stage,
// program, modality and grade are in it too: each select offers what the
// ones above it leave.
//
// Once a stage is chosen (`fromCatalog`), program, modality and grade come
// from the catalogs (in the campus) instead of from the groups, and the
// grades are those of exactly what is chosen (see isGradeOf): the stage's
// without program, the program's without modality, the modality's. With
// none, `gradeAsk` says what to choose first.
export const useGroupNarrowing = (
    { allGroups, programNames, modalityNames, campusesOf, catalog }: ReturnType<typeof useCoreGroups>,
    stageKey: string,
    { programId, modalityId, programYearKey }: GroupNarrowing,
    campusFilter?: string,
) => {
    const cascade = !!stageKey;
    const chosenProgram = programId ? Number(programId) : null;
    const chosenModality = modalityId ? Number(modalityId) : null;
    const campusGroups = useMemo(
        () =>
            campusFilter === undefined
                ? allGroups
                : allGroups.filter((group) => {
                      const of = (map: Map<number, number[] | undefined>, id: number | null | undefined) =>
                          id == null ? true : inCampus(map.get(id), campusFilter);
                      return (
                          inCampus(group.campus_ids, campusFilter) &&
                          of(campusesOf.stages, group.academic_stage_id) &&
                          of(campusesOf.programYears, group.program_year_id) &&
                          of(campusesOf.programs, group.program_year?.academic_program_id) &&
                          of(campusesOf.modalities, group.program_year?.academic_modality_id)
                      );
                  }),
        [allGroups, campusesOf, campusFilter],
    );
    const stageGroups = useMemo(
        () =>
            stageKey
                ? campusGroups.filter((group) => group.academic_stage?.academic_stage_key === stageKey)
                : campusGroups,
        [campusGroups, stageKey],
    );
    const programGroups = useMemo(
        () =>
            programId
                ? stageGroups.filter((group) => String(group.program_year?.academic_program_id) === programId)
                : stageGroups,
        [stageGroups, programId],
    );
    const modalityGroups = useMemo(
        () =>
            modalityId
                ? programGroups.filter((group) => String(group.program_year?.academic_modality_id) === modalityId)
                : programGroups,
        [programGroups, modalityId],
    );
    const gradeGroups = useMemo(
        () =>
            programYearKey
                ? modalityGroups.filter(
                      (group) =>
                          group.program_year?.program_year_key === programYearKey &&
                          // the same grade key is in several programs
                          (!cascade ||
                              (!!group.program_year && isGradeOf(group.program_year, chosenProgram, chosenModality))),
                  )
                : modalityGroups,
        [modalityGroups, programYearKey, cascade, chosenProgram, chosenModality],
    );

    const groupPrograms = useMemo(
        () =>
            uniqueOptions(
                stageGroups
                    .map((group) => group.program_year?.academic_program_id)
                    .filter((id): id is number => id != null)
                    .filter((id) => inCampus(campusesOf.programs.get(id), campusFilter))
                    .map((id) => ({ value: String(id), label: programNames.get(id) ?? String(id) })),
            ),
        [stageGroups, programNames, campusesOf, campusFilter],
    );
    const groupModalities = useMemo(
        () =>
            uniqueOptions(
                programGroups
                    .map((group) => group.program_year?.academic_modality_id)
                    .filter((id): id is number => id != null)
                    .filter((id) => inCampus(campusesOf.modalities.get(id), campusFilter))
                    .map((id) => ({ value: String(id), label: modalityNames.get(id) ?? String(id) })),
            ),
        [programGroups, modalityNames, campusesOf, campusFilter],
    );
    const groupProgramYears = useMemo(
        () =>
            uniqueOptions(
                modalityGroups
                    .map((group) => group.program_year)
                    .filter((year) => !!year?.program_year_key)
                    .map((year) => ({
                        value: year.program_year_key,
                        label: year.description || year.program_year_key,
                    })),
            ),
        [modalityGroups],
    );

    // (from the catalogs, once a stage is chosen)
    const stageId = catalog.stageIds.get(stageKey);
    const catalogPrograms = useMemo(
        () =>
            cascade
                ? catalog.programs
                      .filter((program) => program.academic_stage_id === stageId)
                      .filter((program) => inCampus(program.campus_ids, campusFilter))
                      .map((program) => ({
                          value: String(program.id),
                          label: programNames.get(program.id) ?? program.academic_program_key,
                      }))
                      .sort(byLabel)
                : [],
        [cascade, catalog, stageId, campusFilter, programNames],
    );
    const catalogModalities = useMemo(
        () =>
            cascade && chosenProgram != null
                ? catalog.modalities
                      .filter((modality) => modality.academic_program_id === chosenProgram)
                      .filter((modality) => inCampus(modality.campus_ids, campusFilter))
                      .map((modality) => ({
                          value: String(modality.id),
                          label: modalityNames.get(modality.id) ?? modality.academic_modality_key,
                      }))
                      .sort(byLabel)
                : [],
        [cascade, catalog, chosenProgram, campusFilter, modalityNames],
    );
    const catalogProgramYears = useMemo(
        () =>
            cascade
                ? catalog.programYears
                      .filter((year) => year.academic_stage_id === stageId)
                      .filter((year) => inCampus(year.campus_ids, campusFilter))
                      .filter((year) => isGradeOf(year, chosenProgram, chosenModality))
                      .sort((a, b) => a.program_year_key.localeCompare(b.program_year_key, "es", { numeric: true }))
                      .map((year) => ({ value: year.program_year_key, label: gradeLabel(year) }))
                : [],
        [cascade, catalog, stageId, campusFilter, chosenProgram, chosenModality],
    );
    const programs = cascade ? catalogPrograms : groupPrograms;
    const modalities = cascade ? catalogModalities : groupModalities;
    const programYears = cascade ? catalogProgramYears : groupProgramYears;
    const gradeAsk = cascade
        ? gradeAsks(
              true,
              programYears.length,
              { chosen: chosenProgram != null, options: programs.length },
              { chosen: chosenModality != null, options: modalities.length },
          )
        : null;

    // Every matching core group, sorted by stage and key.
    const matchingGroups = useMemo(
        () =>
            [...gradeGroups].sort(
                (a, b) =>
                    (a.academic_stage?.precedence ?? 0) - (b.academic_stage?.precedence ?? 0) ||
                    a.academic_group_key.localeCompare(b.academic_group_key, "es", { numeric: true }) ||
                    a.id - b.id,
            ),
        [gradeGroups],
    );

    // The core has some groups twice (same key, different id); keep one.
    const groups = useMemo(
        () =>
            matchingGroups.filter(
                (group, i, list) => list.findIndex((g) => g.academic_group_key === group.academic_group_key) === i,
            ),
        [matchingGroups],
    );

    const groupOptions = useMemo<SelectOption[]>(
        () => groups.map((group) => ({ value: group.academic_group_key, label: groupLabel(group) })),
        [groups],
    );

    return {
        programs,
        modalities,
        programYears,
        fromCatalog: cascade,
        gradeAsk,
        groups,
        matchingGroups,
        groupOptions,
    };
};

// Every core id of a group key (see the duplicates note above).
export const groupIdsByKey = (allGroups: IAcademicGroup[], groupKey: string) =>
    allGroups.filter((group) => group.academic_group_key === groupKey).map((group) => group.id);
