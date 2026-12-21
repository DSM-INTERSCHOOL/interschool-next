import { useCallback, useEffect, useMemo, useState } from "react";

import { IAcademicStage } from "@/interfaces/IAcademicStage";
import { Role } from "@/interfaces/IAccess";
import { PeopleKind, PeopleMeta, PeoplePage, PeopleQuery } from "@/interfaces/IPeople";
import { getApiErrorMessage } from "@/lib/apiError";
import { getRoles } from "@/services/access.service";
import { CoreCampus, getCampuses } from "@/services/group-student.service";
import { getAllStages, getPeopleMeta, listPeople } from "@/services/people.service";

export const PER_PAGE = 25;

// What a catalog of people needs: what the kind shows (meta), the catalogs
// it chooses from (roles, campuses, stages: only those the kind uses) and
// the page of people of the filters.
export const usePeopleCatalog = (kind: PeopleKind) => {
    const [meta, setMeta] = useState<PeopleMeta | null>(null);
    const [roles, setRoles] = useState<Role[]>([]);
    const [campuses, setCampuses] = useState<CoreCampus[]>([]);
    const [stages, setStages] = useState<IAcademicStage[]>([]);
    const [query, setQuery] = useState<PeopleQuery>({ page: 1, per_page: PER_PAGE });
    const [page, setPage] = useState<PeoplePage | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        let cancelled = false;
        getPeopleMeta(kind)
            .then(async (found) => {
                if (cancelled) return;
                setMeta(found);
                const [foundRoles, foundCampuses, foundStages] = await Promise.all([
                    found.roles ? getRoles("META") : Promise.resolve([]),
                    found.scopes.includes("campus") ? getCampuses({ all: true }) : Promise.resolve([]),
                    found.scopes.includes("academic_stage") ? getAllStages() : Promise.resolve([]),
                ]);
                if (cancelled) return;
                // the system roles (student, relative, teacher) come from the person's type
                setRoles(foundRoles.filter((role) => !role.system));
                setCampuses(foundCampuses);
                setStages(foundStages);
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "No se pudo cargar el catálogo")));
        return () => {
            cancelled = true;
        };
    }, [kind]);

    useEffect(() => {
        let cancelled = false;
        const timer = setTimeout(() => {
            setLoading(true);
            listPeople(kind, query)
                .then((found) => !cancelled && setPage(found))
                .catch((err) => !cancelled && setError(getApiErrorMessage(err, "No se pudo cargar la lista")))
                .finally(() => !cancelled && setLoading(false));
        }, 250);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [kind, query, reload]);

    // a filter changed: back to the first page
    const filter = useCallback(
        (changes: PeopleQuery) => setQuery((current) => ({ ...current, ...changes, page: 1 })),
        [],
    );
    const goTo = useCallback((number: number) => setQuery((current) => ({ ...current, page: number })), []);
    const refresh = useCallback(() => setReload((n) => n + 1), []);

    const roleName = useMemo(() => new Map(roles.map((role) => [role.id, role.name])), [roles]);
    const campusName = useMemo(
        () => new Map(campuses.map((campus) => [campus.id, campus.name || campus.campus_key])),
        [campuses],
    );
    const stageName = useMemo(
        () => new Map(stages.map((stage) => [stage.id, stage.description || stage.academic_stage_key])),
        [stages],
    );

    return {
        meta,
        roles,
        campuses,
        stages,
        // with a single campus it's every user's: not asked
        manyCampuses: campuses.length > 1,
        query,
        filter,
        goTo,
        refresh,
        page,
        loading,
        error,
        setError,
        roleName,
        campusName,
        stageName,
    };
};

export type PeopleCatalogState = ReturnType<typeof usePeopleCatalog>;
