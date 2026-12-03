// Copying the courses of a group in a year (course-graph): to another group
// of the same year, or to the same group in another year.

export interface CourseCloneRequest {
    source_academic_year_id: string;
    source_group_id: string;
    target_academic_year_id: string;
    target_group_id: string;
    // The target group's (keys), replacing the source's; for another group.
    academic_program_id?: string | null;
    academic_modality_id?: string | null;
    program_year_id?: string | null;
    created_by?: string | null;
}

export interface CourseCloneSubject {
    course_id: string;
    name?: string | null;
    reason?: string | null;
}

export interface CourseCloneResult {
    source: { academic_year_id: string; group_id: string };
    target: { academic_year_id: string; group_id: string };
    created_subjects: CourseCloneSubject[];
    created_courses: number;
    skipped: CourseCloneSubject[]; // already in the target
}

// Per year and group: its subjects (root courses) and all its courses.
export interface CourseCloneSummaryRow {
    academic_year_id: string;
    group_id: string;
    roots: number;
    courses: number;
}
