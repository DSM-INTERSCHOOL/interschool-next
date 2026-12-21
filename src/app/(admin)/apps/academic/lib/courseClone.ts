import { IAcademicGroup } from "@/interfaces/IAcademicGroup";
import { CourseCloneResult } from "@/interfaces/ICourseClone";

export const COURSE_CLONES_PATH = "/apps/academic/course-clones";

// The program, modality and grade keys of a core group, as course-graph
// stores them on courses (for a copy to another group).
export const groupCourseFields = (
    group: IAcademicGroup | null | undefined,
    programKeys: Map<number, string>,
    modalityKeys: Map<number, string>,
) => {
    const programYear = group?.program_year;
    return {
        academic_program_id:
            programYear?.academic_program_id != null
                ? (programKeys.get(programYear.academic_program_id) ?? null)
                : null,
        academic_modality_id:
            programYear?.academic_modality_id != null
                ? (modalityKeys.get(programYear.academic_modality_id) ?? null)
                : null,
        program_year_id: programYear?.program_year_key ?? null,
    };
};

// "3 materias (19 cursos) · 1 omitida"
export const cloneResultText = (result: CourseCloneResult) => {
    const created = result.created_subjects.length;
    const parts = [
        created === 0
            ? "Ninguna materia nueva"
            : `${created} ${created === 1 ? "materia" : "materias"} (${result.created_courses} cursos)`,
    ];
    if (result.skipped.length)
        parts.push(`${result.skipped.length} ${result.skipped.length === 1 ? "omitida" : "omitidas"}`);
    return parts.join(" · ");
};
