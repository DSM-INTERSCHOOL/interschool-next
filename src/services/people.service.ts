import { IAcademicStage } from "@/interfaces/IAcademicStage";
import { PeopleKind, PeopleMeta, PeoplePage, PeopleQuery, PersonInput, PersonRow } from "@/interfaces/IPeople";
import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";

// The catalogs of people of core (/schools/{id}/people/{kind}).

const base = (kind: PeopleKind) => `/${getOrgConfig().schoolId}/people/${kind}`;
const clean = (params: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""));

export const getPeopleMeta = async (kind: PeopleKind): Promise<PeopleMeta> =>
    (await api.get<PeopleMeta>(`${base(kind)}/meta`)).data;

export const listPeople = async (kind: PeopleKind, query: PeopleQuery): Promise<PeoplePage> =>
    (await api.get<PeoplePage>(base(kind), { params: clean({ ...query }) })).data;

export const getPerson = async (kind: PeopleKind, personId: number): Promise<PersonRow> =>
    (await api.get<PersonRow>(`${base(kind)}/${personId}`)).data;

export const savePerson = async (kind: PeopleKind, data: PersonInput, personId?: number): Promise<PersonRow> =>
    personId
        ? (await api.put<PersonRow>(`${base(kind)}/${personId}`, data)).data
        : (await api.post<PersonRow>(base(kind), data)).data;

// Every active stage of the school, with its campuses (not only those of the
// user's access scope: who manages access gives any of them).
export const getAllStages = async (): Promise<IAcademicStage[]> => {
    const { data } = await api.get<IAcademicStage[]>(`/${getOrgConfig().schoolId}/academic-stages`, {
        params: { status: "ACTIVO" },
    });
    return [...data].sort((a, b) => a.precedence - b.precedence);
};
