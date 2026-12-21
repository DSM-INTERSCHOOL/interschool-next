// Curriculums (planes de estudio) from the course-graph API.
// academic_stage_id / academic_program_id / academic_modality_id hold the
// core *keys* ("BA", "BABASICO", …), not the numeric core ids.
export interface CurriculumRead {
    school_id: string;
    curriculum_id: string;
    curriculum_name: string;
    academic_stage_id: string;
    academic_program_id?: string | null;
    academic_modality_id?: string | null;
    effective_date: string;
    official_code?: string | null;
    official_date?: string | null;
    official_number_key?: string | null;
    required_credits?: number | null;
    elective_credits?: number | null;
    required_subjects?: number | null;
    elective_subjects?: number | null;
    // The grade scale is set by the grade configs; older curricula keep
    // theirs, used only when no config applies.
    min_grade?: number | null;
    max_grade?: number | null;
    min_passed_grade?: number | null;
    official_certificate_code?: string | null;
    official_program_id?: string | null;
    status?: string | null;
    created_by?: string | null;
    modified_by?: string | null;
    created?: string | null;
    modified?: string | null;
}

// The API's PATCH replaces every field (model_dump without exclude_unset),
// so updates always send the whole record.
export type CurriculumUpdate = Omit<CurriculumRead, "curriculum_id" | "created" | "modified">;

export type CurriculumCreate = Omit<CurriculumRead, "created" | "modified">;
