import { getOrgConfig } from "@/lib/orgConfig";
import { coursePersonExists, upsertCoursePerson } from "@/services/enrollment.service";

// Pieces shared by the screens that enroll students in courses (by group and
// by student): course-graph needs its own copy of the person. Enrollments are
// written only to course-graph: the core derives its subject enrollments from
// them (academic record sync).

// A student as the core describes them (person search or group enrollment).
export interface CoreStudent {
    person_internal_id: string; // = course-graph person_id
    person_id: number; // core id
    legacy_person_id?: string | null;
    given_name: string;
    paternal_name: string;
    maternal_name?: string | null;
}

export const studentFullName = (student: Pick<CoreStudent, "given_name" | "paternal_name" | "maternal_name">) =>
    [student.paternal_name, student.maternal_name, student.given_name]
        .map((part) => part?.trim())
        .filter((part, i, parts) => part && parts.indexOf(part) === i)
        .join(" ");

// Creates the person (a student by default) in course-graph from the core
// data when missing. Returns whether it had to create it.
export const ensureCoursePerson = async (student: CoreStudent, personType = "STUDENT"): Promise<boolean> => {
    const { schoolId } = getOrgConfig();
    if (await coursePersonExists({ schoolId, personId: student.person_internal_id })) return false;
    await upsertCoursePerson({
        schoolId,
        person: {
            school_id: String(schoolId),
            person_id: student.person_internal_id,
            first_name: student.given_name,
            second_name: student.paternal_name,
            third_name: student.maternal_name ?? "",
            person_type: personType,
            legacy_person_id: student.legacy_person_id ?? String(student.person_id),
        },
    });
    return true;
};
