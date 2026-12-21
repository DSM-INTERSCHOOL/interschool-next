// Course-graph enrollment (Person -[ENROLLMENT]-> Course), flattened as
// `GET /enrollments` returns it.
export interface EnrollmentRow {
    enrollment_internal_id: string; // "{person_id}-{role_type}-{course_id}"
    role_type: string;
    // of a teacher: TITULAR, ADJUNTO or ASISTENTE, and their order
    teacher_role?: string | null;
    teacher_order?: number | null;
    course_id: string;
    course_name: string;
    subject_id: string;
    group_id: string;
    academic_year_id: string;
    is_root: boolean;
    curriculum_id?: number | string | null;
    person_id: string;
    person_type: string | null;
    person_first_name: string | null;
    person_second_name: string | null;
    person_third_name: string | null;
}

// Course-graph person; `person_id` is the core `person_internal_id`.
export interface CoursePersonCreate {
    school_id: string;
    person_id: string;
    first_name: string;
    second_name: string;
    third_name?: string;
    person_type: string;
    legacy_person_id: string;
}

// Group enrollment of a student as the core returns it (`GET /group-enrollments`),
// limited to the fields used here.
export interface GroupStudent {
    person_id: number;
    person_internal_id: string;
    legacy_person_id: string | null;
    campus_id: number;
    academic_year_id: number;
    academic_stage_id: number;
    academic_program_id: number | null;
    academic_modality_id: number | null;
    program_year_id: number | null;
    academic_group_id: number | null;
    given_name: string;
    paternal_name: string;
    maternal_name: string | null;
    full_name: string | null;
    person_type: string;
    academic_group_key: string | null;
    academic_stage_key?: string | null;
    academic_year_key?: string | null;
    enrollment_type: string | null;
    // Further fields of the core's flat group enrollment.
    enrollment_id?: string;
    enrollment_status?: string | null;
    enrollment_date?: string | null;
    shift?: string | null;
    curriculum_id?: string | null;
    email?: string | null;
    academic_year_description?: string | null;
    academic_stage_description?: string | null;
    academic_program_key?: string | null;
    academic_program_description?: string | null;
    academic_modality_key?: string | null;
    academic_modality_description?: string | null;
    program_year_key?: string | null;
    program_year_description?: string | null;
    academic_group_label?: string | null;
}

// Student from the core person search (`GET /persons?person_types=STUDENT`),
// limited to the fields used here.
export interface CoreStudentResult {
    id: number;
    person_internal_id: string;
    legacy_person_id: string | null;
    given_name: string;
    paternal_name: string;
    maternal_name: string | null;
    email: string | null;
    status: string | null;
}
