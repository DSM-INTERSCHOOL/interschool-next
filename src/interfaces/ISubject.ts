// Subjects (materias) from the course-graph API.
export interface SubjectRead {
    school_id?: string | null;
    subject_id: string;
    subject_name: string;
    academic_stage_id: string; // academic stage key: "BA", "PR", "SE", …
    subject_type: string;
    label?: string | null;
    academy_id?: string | null;
    department_id?: string | null;
    category_id?: string | null;
    faculty_id?: string | null;
    created?: string | null;
    modified?: string | null;
    created_by?: string | null;
    modified_by?: string | null;
}

export interface SubjectCreate {
    school_id: string;
    subject_id: string;
    subject_name: string;
    academic_stage_id: string;
    subject_type: string;
    label?: string;
    academy_id?: string;
    department_id?: string;
    category_id?: string;
    faculty_id?: string;
    created_by?: string;
    modified_by?: string;
}

// The stage and the ID can't change after creation. null clears a field.
export interface SubjectUpdate {
    subject_name?: string;
    subject_type?: string;
    label?: string | null;
    academy_id?: string | null;
    department_id?: string | null;
    category_id?: string | null;
    faculty_id?: string | null;
    modified_by?: string;
}

export interface SubjectListParams {
    page: number;
    perPage: number;
    search?: string;
    academicStageId?: string;
}
