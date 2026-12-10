import { useCallback, useEffect, useMemo, useState } from "react";

import { IAcademicStage } from "@/interfaces/IAcademicStage";
import { getOrgConfig } from "@/lib/orgConfig";
import { getAcademicStagesByPrecedence } from "@/services/academic-stage.service";
import { CoreCampus, getCampuses } from "@/services/group-student.service";

import { SelectOption } from "./useAcademicOptions";

// The school's campuses (planteles), from core. Every school has at least
// one; stages, programs, modalities, grades and groups are each tied to one
// or more of them. With a single campus it's assumed everywhere: no screen
// asks for it.

interface LoadedCampuses {
    // those the user has access to
    campuses: CoreCampus[];
    // whether the school has a single campus (then everything is in it)
    schoolSingle: boolean;
}

const loaded = new Map<string, Promise<LoadedCampuses>>();

// Read once per school (every filter screen asks for them).
export const loadCampuses = (): Promise<LoadedCampuses> => {
    const { schoolId } = getOrgConfig();
    const key = String(schoolId);
    if (!loaded.has(key)) {
        const request = Promise.all([getCampuses(), getCampuses({ all: true })])
            .then(([campuses, all]) => ({ campuses, schoolSingle: all.length === 1 }))
            .catch((error) => {
                loaded.delete(key);
                throw error;
            });
        loaded.set(key, request);
    }
    return loaded.get(key)!;
};

const loadedStages = new Map<string, Promise<IAcademicStage[]>>();

// The stages with their campuses, read once per school (to know whether the
// stage says the campus; see useCampusSelection).
const loadStages = (): Promise<IAcademicStage[]> => {
    const key = String(getOrgConfig().schoolId);
    if (!loadedStages.has(key)) {
        const request = getAcademicStagesByPrecedence().catch((error) => {
            loadedStages.delete(key);
            throw error;
        });
        loadedStages.set(key, request);
    }
    return loadedStages.get(key)!;
};

// After the catalog changes: read again by the next screen that asks.
export const forgetCampuses = () => {
    loaded.delete(String(getOrgConfig().schoolId));
    loadedStages.delete(String(getOrgConfig().schoolId));
};

export const campusLabel = (campus: CoreCampus) =>
    campus.name && campus.name !== campus.campus_key ? campus.name : campus.campus_key;

export const useCampuses = () => {
    const [campuses, setCampuses] = useState<CoreCampus[]>([]);
    const [schoolSingle, setSchoolSingle] = useState(false);
    const [read, setRead] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        loadCampuses()
            .then((found) => {
                if (cancelled) return;
                setCampuses(found.campuses);
                setSchoolSingle(found.schoolSingle);
                setRead(true);
            })
            .catch(() => !cancelled && setError("No se pudieron cargar los planteles"))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, []);

    const options = useMemo<SelectOption[]>(
        () => campuses.map((campus) => ({ value: String(campus.id), label: campusLabel(campus) })),
        [campuses],
    );
    // (`read`: false when they couldn't be read)
    return { campuses, options, loading, error, single: campuses.length === 1, schoolSingle, read };
};

/**
 * The campus a filter screen works in: the first filter (after the cycle),
 * from which the stages, programs, modalities and groups are offered. With a
 * single campus it's that one (the field isn't shown); with several, none
 * until the user picks one (each time the screen is opened: not remembered).
 *
 * When the stage says the campus (each stage is in a single campus, so each
 * campus has its own stages), the campus isn't asked either (`byStage`): every
 * stage is offered and its campus is the stage's (`campusOfStage`).
 *
 * `filter` is what the options are narrowed by: the campus id, "" while none
 * is chosen (nothing is offered) or undefined when the school has a single
 * campus (every stage is assumed in it, linked or not), its campuses couldn't
 * be read or the stage says the campus (nothing is narrowed).
 *
 * The campuses are those the user has access to (all of them when the school
 * has one, see getCampuses).
 */
export const useCampusSelection = () => {
    const { campuses, options, loading: campusesLoading, error, single, schoolSingle, read } = useCampuses();
    const [chosen, setChosen] = useState("");
    // stage key → its campus, when every stage is in a single one (null: not so)
    const [stageCampus, setStageCampus] = useState<Map<string, string> | null>(null);
    const [stagesLoading, setStagesLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        loadStages()
            .then((stages) => {
                if (cancelled) return;
                const each = stages.length > 0 && stages.every((stage) => stage.campus_ids?.length === 1);
                setStageCampus(
                    each
                        ? new Map(stages.map((stage) => [stage.academic_stage_key, String(stage.campus_ids![0])]))
                        : null,
                );
            })
            .catch(() => !cancelled && setStageCampus(null))
            .finally(() => !cancelled && setStagesLoading(false));
        return () => {
            cancelled = true;
        };
    }, []);

    const campusId = single ? String(campuses[0].id) : options.some((option) => option.value === chosen) ? chosen : "";

    const setCampusId = setChosen;

    const loading = campusesLoading || (!single && stagesLoading);
    const byStage = !single && options.length > 1 && stageCampus !== null;
    const campusOfStage = useCallback(
        (stageKey?: string | null): string | undefined =>
            single ? campusId || undefined : stageKey ? stageCampus?.get(stageKey) : undefined,
        [single, campusId, stageCampus],
    );

    // (with no campus the user has access to: nothing; when they couldn't
    // be read: nothing is narrowed)
    const filter: string | undefined = loading
        ? ""
        : campuses.length === 0
          ? read
              ? ""
              : undefined
          : schoolSingle || byStage
            ? undefined
            : campusId;
    return { campuses, options, campusId, setCampusId, single, loading, error, filter, byStage, campusOfStage };
};

export type CampusSelection = ReturnType<typeof useCampusSelection>;

/**
 * Whether a record tied to these campuses is in the campus chosen (a filter
 * of useCampusSelection). A record whose campuses aren't known (undefined:
 * not read) isn't hidden.
 */
export const inCampus = (campusIds: number[] | undefined, filter: string | undefined) => {
    if (filter === undefined) return true;
    if (filter === "") return false;
    if (campusIds === undefined) return true;
    return campusIds.includes(Number(filter));
};
