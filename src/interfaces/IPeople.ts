// The catalogs of people of core (/schools/{id}/people/{kind}): users now,
// students and teachers later. Each kind says what it shows and edits
// (PeopleMeta), so one screen draws them all.

export type PeopleKind = "users" | "students" | "teachers";

export interface PeopleField {
    name: string; // the person's column
    label: string;
    type: "text" | "email" | "phone" | "date" | "select";
    required: boolean;
    options: string[]; // a select's
    list: boolean; // shown as a column of the list
}

export interface PeopleMeta {
    kind: PeopleKind;
    label: string; // "Usuarios"
    singular: string; // "usuario"
    statuses: string[]; // the first is a new one's
    fields: PeopleField[];
    roles: boolean; // access roles are chosen
    scopes: ("campus" | "academic_stage")[]; // the campuses and stages they see
    credential: boolean; // a password can be given
}

export interface PersonRow {
    person_id: number;
    person_internal_id: string;
    type: string;
    status: string;
    name: string;
    last_login: string | null;
    created: string | null;
    modified: string | null;
    has_credential: boolean;
    role_ids: number[];
    campus_ids: number[];
    stage_ids: number[];
    // the kind's fields (PeopleMeta.fields)
    [field: string]: unknown;
}

export interface PeoplePage {
    data: PersonRow[];
    total: number;
    page: number;
    per_page: number;
}

export interface PeopleQuery {
    search?: string;
    status?: string;
    role_id?: number;
    campus_id?: number;
    stage_id?: number;
    page?: number;
    per_page?: number;
}

// What's sent: what's undefined is left as it is.
export interface PersonInput {
    person_internal_id?: string; // on create only
    status?: string;
    data?: Record<string, string | null>;
    role_ids?: number[];
    campus_ids?: number[];
    stage_ids?: number[];
    password?: string; // a new one
}
