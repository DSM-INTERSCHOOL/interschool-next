// Subjects inside a curriculum (CurriculumSubject nodes in course-graph) and
// the parent → child "HAS_CURRICULUM_SUBJECT" associations between them.

export type GradeAttributeKey = "mark" | "absence" | "behavior" | "note" | "feedback" | "extra1" | "extra2" | "extra3";

// Relationship as the API returns it: three parallel lists.
export interface CurriculumSubjectRelationData {
    association_type?: string | null;
    grade_attributes: string[];
    aggregation_types: string[];
    weights: number[];
}

export interface ChildCurriculumSubject {
    child_curriculum_subject: CurriculumSubjectRead;
    relationship_type: string;
    relationship_data: CurriculumSubjectRelationData;
}

export interface CurriculumSubjectRead {
    school_id: string;
    curriculum_id: string;
    subject_id: string;
    subject_name: string;
    program_year_id: string;
    curriculum_subject_type: string;
    curriculum_subject_area: string;
    label?: string | null;
    academy_id?: string | null;
    department_id?: string | null;
    category_id?: string | null;
    faculty_id?: string | null;
    sequence: number;
    credits: number;
    total_hours?: number | null;
    aggregation_type: string;
    in_aggregation: boolean;
    recovery_mode?: string | null;
    curriculum_subject_mode?: string | null;
    certificate_subject_id?: string | null;
    certificate_subject_type_id?: string | null;
    official_id?: string | null;
    official_name?: string | null;
    is_root?: boolean | null;
    created_by?: string | null;
    modified_by?: string | null;
    created?: string | null;
    modified?: string | null;
    child_curriculum_subjects?: ChildCurriculumSubject[] | null;
}

export interface CurriculumSubjectFields {
    program_year_id: string;
    curriculum_subject_type: string;
    curriculum_subject_area: string;
    subject_name: string;
    label?: string | null;
    academy_id?: string | null;
    department_id?: string | null;
    category_id?: string | null;
    faculty_id?: string | null;
    sequence: number;
    credits: number;
    total_hours?: number | null;
    aggregation_type: string;
    in_aggregation: boolean;
    recovery_mode?: string | null;
    curriculum_subject_mode?: string | null;
    certificate_subject_id?: string | null;
    certificate_subject_type_id?: string | null;
    official_id?: string | null;
    official_name?: string | null;
    is_root: boolean;
}

export interface CurriculumSubjectCreate extends CurriculumSubjectFields {
    school_id: string;
    curriculum_id: string;
    subject_id: string;
    created_by?: string;
    modified_by?: string;
}

// PATCH uses exclude_unset, but the model still requires the base fields.
export interface CurriculumSubjectUpdate extends CurriculumSubjectFields {
    modified_by?: string;
}

// Relationship as the API expects it on create/update: keyed by attribute.
export interface RelationshipPayload {
    association_type: string;
    grade_attributes: Partial<Record<GradeAttributeKey, { aggregation_type: string; weight: string }>>;
}
