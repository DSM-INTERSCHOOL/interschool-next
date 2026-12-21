import { CoreStudentResult, GroupStudent } from "@/interfaces/IEnrollment";
import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";

// Students enrolled in a group in an academic year (core group enrollments).
// Takes core ids; a group key can map to more than one id.
export const getGroupStudents = async ({
    academicYearId,
    groupIds,
}: {
    academicYearId: number;
    groupIds: number[];
}): Promise<GroupStudent[]> => {
    const { schoolId } = getOrgConfig();
    const response = await api.get<GroupStudent[]>(`/${schoolId}/group-enrollments`, {
        params: { academic_years: [academicYearId], academic_groups: groupIds, enrollment_types: ["STUDENT"] },
        // The API expects repeated keys: academic_groups=1&academic_groups=2.
        paramsSerializer: { indexes: null },
    });
    return response.data;
};

// The group enrollment(s) of one or more students in an academic year
// (normally one per student): the active ones, or those of `statuses` (ACTIVA
// and BAJA: the withdrawn too).
export const getStudentGroupEnrollments = async ({
    academicYearId,
    personId,
    personIds,
    statuses,
}: {
    academicYearId: number;
    personId?: number; // core id
    personIds?: number[]; // core ids
    statuses?: string[];
}): Promise<GroupStudent[]> => {
    const ids = personIds ?? (personId != null ? [personId] : []);
    if (ids.length === 0) return [];
    const { schoolId } = getOrgConfig();
    const response = await api.get<GroupStudent[]>(`/${schoolId}/group-enrollments`, {
        params: {
            academic_years: [academicYearId],
            person_ids: ids,
            enrollment_types: ["STUDENT"],
            ...(statuses?.length ? { statuses } : {}),
        },
        paramsSerializer: { indexes: null },
    });
    return response.data;
};

// Withdrawals (bajas), reactivations and cancellations of a group enrollment
// (core): BAJA keeps it (status BAJA) and takes the student out of their
// courses keeping the grades; REACTIVACION puts them back in the same group
// with them; CANCELACION deletes it with the grades (final).
export type EnrollmentOperation = "BAJA" | "REACTIVACION" | "CANCELACION";

export interface EnrollmentOperationInput {
    operation_date: string; // YYYY-MM-DD: fecha de la baja (reactivación, cancelación)
    effective_date: string | null; // fecha efectiva (módulo de finanzas)
    reason?: string | null; // required in BAJA and CANCELACION
    notes?: string | null;
}

export interface EnrollmentEventCourse {
    course_id: string;
    name: string;
    subject_id: string | null;
    group_id: string | null;
    subject_type: string;
    grades: number;
}

export interface GroupEnrollmentEvent {
    id: number;
    group_enrollment_id: string;
    operation: EnrollmentOperation;
    operation_date: string;
    effective_date: string | null;
    reason: string | null;
    notes: string | null;
    source: "MANUAL" | "SYNC";
    created_by: string | null;
    created_by_name: string | null;
    created: string;
    snapshot: { courses?: EnrollmentEventCourse[]; grades_deleted?: number };
}

export interface EnrollmentOperationResult {
    enrollment_id: string;
    status: string | null;
    event: GroupEnrollmentEvent;
    courses: EnrollmentEventCourse[];
    enrollments?: number;
    grades_deleted?: number;
}

const OPERATION_PATHS: Record<EnrollmentOperation, string> = {
    BAJA: "withdraw",
    REACTIVACION: "reactivate",
    CANCELACION: "cancel",
};

export const applyEnrollmentOperation = async (
    enrollmentId: string,
    operation: EnrollmentOperation,
    input: EnrollmentOperationInput,
): Promise<EnrollmentOperationResult> => {
    const { schoolId } = getOrgConfig();
    const response = await api.post<EnrollmentOperationResult>(
        `/${schoolId}/group-enrollments/${enrollmentId}/${OPERATION_PATHS[operation]}`,
        input,
    );
    return response.data;
};

// The student's operations in the year, newest first.
export const getEnrollmentEvents = async ({
    academicYearId,
    personId,
}: {
    academicYearId: number;
    personId: number; // core id
}): Promise<GroupEnrollmentEvent[]> => {
    const { schoolId } = getOrgConfig();
    const response = await api.get<GroupEnrollmentEvent[]>(`/${schoolId}/group-enrollment-events`, {
        params: { academic_year_id: academicYearId, person_id: personId },
    });
    return response.data;
};

// Core group enrollment, by ids. The core keeps one STUDENT enrollment per
// person, campus, year and stage: an upsert with status ACTIVA creates it or
// moves the student to the given group (withdrawals: applyEnrollmentOperation).
export interface GroupEnrollmentUpsert {
    campus_id: number;
    person_id: number;
    academic_year_id: number;
    academic_stage_id: number;
    academic_program_id: number | null;
    academic_modality_id: number | null;
    program_year_id: number | null;
    academic_group_id: number | null;
    shift: string | null;
    status: string;
    enrollment_type: "STUDENT";
    enrollment_date: string | null; // YYYY-MM-DD
    curriculum_id?: string | null;
}

export const upsertGroupEnrollment = async (payload: GroupEnrollmentUpsert) => {
    const { schoolId } = getOrgConfig();
    const response = await api.put(`/${schoolId}/group-enrollments`, { type: "by_id", ...payload });
    return response.data;
};

export interface CoreCampus {
    id: number;
    campus_key: string;
    name: string;
}

// The campuses the user has access to (all of them when the school has one);
// with `all`, every campus (the catalog forms, that link records to them).
export const getCampuses = async ({ all = false }: { all?: boolean } = {}): Promise<CoreCampus[]> => {
    const { schoolId } = getOrgConfig();
    const response = await api.get<CoreCampus[]>(`/${schoolId}/campuses`, {
        params: all ? undefined : { filter_by_user_access_scope: true },
    });
    return response.data;
};

// Persons of a type whose name, email or id contain `search` (core).
const searchCorePersons = async (personType: string, search: string, limit: number): Promise<CoreStudentResult[]> => {
    const { schoolId } = getOrgConfig();
    const response = await api.get<{ items: CoreStudentResult[] }>(`/${schoolId}/persons`, {
        params: { person_types: personType, search, limit },
    });
    return response.data.items;
};

// Students whose name, email or id contain `search` (core).
export const searchCoreStudents = (search: string, limit = 20) => searchCorePersons("STUDENT", search, limit);

// Teachers whose name, email or id contain `search` (core).
export const searchCoreTeachers = (search: string, limit = 20) => searchCorePersons("TEACHER", search, limit);
