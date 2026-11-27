import { GroupStudent } from "@/interfaces/IEnrollment";
import { getOrgConfig } from "@/lib/orgConfig";
import { coursePersonExists, upsertCoursePerson } from "@/services/enrollment.service";
import { subjectEnrollmentService } from "@/services/subject-enrollment.service";

// Pieces shared by the screens that enroll students in courses (by group and
// by student): course-graph needs its own copy of the person, and for now
// every enrollment is also written to the core.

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

// The course data the core keeps for a subject enrollment.
export interface CoreCourse {
    subject_id: string;
    name: string;
    curriculum_id?: number | string | null;
}

// Double write, for now: the core keeps one subject enrollment per root
// course (sub-courses aren't mirrored), placed with the ids of the student's
// group enrollment in that year. `active` false deletes it. Returns how many
// writes failed.
export const syncCoreSubjectEnrollments = async (
    pairs: { groupEnrollment: GroupStudent; course: CoreCourse }[],
    active: boolean,
): Promise<number> => {
    const { schoolId } = getOrgConfig();
    const today = new Date().toISOString().slice(0, 10);
    const results = await Promise.allSettled(
        pairs.map(({ groupEnrollment: student, course }) =>
            subjectEnrollmentService.upsert(schoolId, {
                type: "by_id",
                campus_id: student.campus_id,
                person_id: student.person_id,
                academic_year_id: student.academic_year_id,
                academic_stage_id: student.academic_stage_id,
                academic_program_id: student.academic_program_id,
                academic_modality_id: student.academic_modality_id,
                program_year_id: student.program_year_id,
                academic_group_id: student.academic_group_id,
                subject_id: course.subject_id,
                subject_name: course.name,
                // Courses added from the subject catalog have no curriculum.
                curriculum_id: course.curriculum_id != null ? String(course.curriculum_id) : null,
                enrollment_type: "STUDENT",
                enrollment_date: today,
                status: active ? "ACTIVA" : "BAJA",
            }),
        ),
    );
    return results.filter((result) => result.status === "rejected").length;
};

export const coreWarning = (failed: number) =>
    failed === 0
        ? null
        : failed === 1
          ? "1 inscripción no se pudo actualizar en el core"
          : `${failed} inscripciones no se pudieron actualizar en el core`;
