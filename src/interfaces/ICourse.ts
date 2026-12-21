import { CurriculumSubjectRelationData } from "./ICurriculumSubject";

// Course-graph course: a subject taught to a group in an academic year.
export interface CourseRead {
    course_id: string;
    school_id: string;
    name: string;
    subject_id: string;
    subject_type: string | null;
    type: string | null;
    academic_year_id: string;
    academic_stage_id: string;
    academic_program_id: string | null;
    academic_modality_id: string | null;
    program_year_id: string | null;
    group_id: string;
    label_group_id: string | null;
    curriculum_id: number | string | null;
    is_root: boolean;
    divisible?: boolean | null;
    position: number | null;
    ordering: string | null;
    record_number?: number | null;
    academy_id?: string | null;
    department_id?: string | null;
    category_id?: string | null;
    faculty_id?: string | null;
    // hours of class actually given to the group in the year
    total_hours?: number | null;
}

// Course with its sub-courses (`merge_courses=true&include_leaves=true`).
export interface ChildCourse {
    child_course: CourseTreeNode;
    relationship_type: string;
    relationship_data: CurriculumSubjectRelationData;
}

export interface CourseTreeNode extends CourseRead {
    child_courses?: ChildCourse[];
}

export interface CourseCreate {
    school_id: string;
    name: string;
    group_id: string;
    subject_id: string;
    subject_type?: string | null;
    academic_year_id: string;
    academic_stage_id: string;
    type: string;
    is_root: boolean;
    divisible: boolean;
    label_group_id?: string | null;
    academic_program_id?: string | null;
    academic_modality_id?: string | null;
    program_year_id?: string | null;
    academy_id?: string | null;
    department_id?: string | null;
    category_id?: string | null;
    faculty_id?: string | null;
    position?: number | null;
    curriculum_id?: number | string | null;
}

export interface CourseUpdate {
    name?: string;
    label_group_id?: string | null;
    position?: number | null;
    divisible?: boolean;
    // null empties it
    total_hours?: number | null;
}

export interface TermOption {
    term_id: string;
    academic_year_id: string;
    academic_stage_id: string;
    description: string;
}
