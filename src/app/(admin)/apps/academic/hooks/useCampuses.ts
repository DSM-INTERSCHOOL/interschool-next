import { useCallback, useEffect, useMemo, useState } from "react";

import { getOrgConfig } from "@/lib/orgConfig";
import { CoreCampus, getCampuses } from "@/services/group-student.service";

import { SelectOption } from "./useAcademicOptions";

// The school's campuses (planteles), from core. Every school has at least
// one; stages, programs, modalities, grades and groups are each tied to one
// or more of them. With a single campus it's assumed everywhere: no screen
// asks for it.

const loaded = new Map<string, Promise<CoreCampus[]>>();

// Read once per school (every filter screen asks for them).
export const loadCampuses = (): Promise<CoreCampus[]> => {
    const { schoolId } = getOrgConfig();
    const key = String(schoolId);
    if (!loaded.has(key)) {
        const request = getCampuses().catch((error) => {
            loaded.delete(key);
            throw error;
        });
        loaded.set(key, request);
    }
    return loaded.get(key)!;
};

export const campusLabel = (campus: CoreCampus) =>
    campus.name && campus.name !== campus.campus_key ? campus.name : campus.campus_key;

export const useCampuses = () => {
    const [campuses, setCampuses] = useState<CoreCampus[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        loadCampuses()
            .then((found) => !cancelled && setCampuses(found))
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
    return { campuses, options, loading, error, single: campuses.length === 1 };
};

const storageKey = () => `academic.campus.${getOrgConfig().schoolId}`;

/**
 * The campus a filter screen works in: the first filter (after the cycle),
 * from which the stages, programs, modalities and groups are offered. With a
 * single campus it's that one (the field isn't shown); with several, the
 * last one chosen (in any screen) until the user picks another.
 *
 * `filter` is what the options are narrowed by: the campus id, "" while none
 * is chosen (nothing is offered) or undefined when the school's campuses
 * couldn't be read (nothing is narrowed).
 */
export const useCampusSelection = () => {
    const { campuses, options, loading, error, single } = useCampuses();
    const [chosen, setChosen] = useState("");

    useEffect(() => {
        try {
            setChosen(window.localStorage.getItem(storageKey()) ?? "");
        } catch {
            // no storage: chosen each time
        }
    }, []);

    const campusId = single ? String(campuses[0].id) : options.some((option) => option.value === chosen) ? chosen : "";

    const setCampusId = useCallback((value: string) => {
        setChosen(value);
        try {
            window.localStorage.setItem(storageKey(), value);
        } catch {
            // no storage: not remembered
        }
    }, []);

    const filter: string | undefined = campuses.length === 0 ? (loading ? "" : undefined) : campusId;
    return { campuses, options, campusId, setCampusId, single, loading, error, filter };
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
