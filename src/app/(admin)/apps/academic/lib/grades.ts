// Picking a grade (program year) after its stage, program and modality.

interface GradeLike {
    program_year_key: string;
    description?: string | null;
    academic_program_id?: number | null;
    academic_modality_id?: number | null;
}

/** A grade by its key, and its description when it says something else. */
export const gradeLabel = (year: GradeLike) =>
    year.description && year.description !== year.program_year_key
        ? `${year.program_year_key} · ${year.description}`
        : year.program_year_key;

/**
 * Whether the grade is of exactly what is chosen: with no program, the
 * stage's grades without one; with a program and no modality, the program's
 * without one; with a modality, the modality's. (The same grade key is in
 * several programs, so a looser match lists grades that can't be told apart.)
 */
export const isGradeOf = (year: GradeLike, programId: number | null, modalityId: number | null) =>
    (year.academic_program_id ?? null) === programId && (year.academic_modality_id ?? null) === modalityId;

/**
 * What to ask first when no grade is of what is chosen and a program or
 * modality to choose may have some (null: there are grades, no stage yet,
 * or nothing left to choose: then the grade isn't shown).
 */
export const gradeAsks = (
    stageChosen: boolean,
    grades: number,
    program: { chosen: boolean; options: number },
    modality: { chosen: boolean; options: number },
): string | null => {
    if (!stageChosen || grades > 0) return null;
    if (!program.chosen && program.options > 0) return "Elige primero el programa";
    if (!modality.chosen && modality.options > 0) return "Elige primero la modalidad";
    return null;
};
