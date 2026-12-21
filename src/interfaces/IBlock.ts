// Blocks (workshops, levels...): a regular course whose grades go, per
// student, to the course the student takes it for (a course "divisible en
// bloques"). A student has one block per course.

export interface BlockCourseRef {
    course_id: string;
    name: string;
    group_id: string;
    subject_id: string;
    academic_year_id: string;
    program_year_id?: string | null;
}

export interface BlockStudent {
    person_id: string;
    name: string;
    role_type: string;
    // PARENT: the block the student takes; BLOCK: the course it takes it for.
    course: BlockCourseRef | null;
}

export interface BlockCandidate {
    course: BlockCourseRef;
    students: number;
}

export interface BlockLinks {
    course: BlockCourseRef & { divisible?: boolean; subject_type?: string | null; academic_stage_id?: string };
    role: "PARENT" | "BLOCK";
    students: BlockStudent[];
    blocks: BlockCandidate[];
}

export interface BlockLinkChange {
    person_id: string;
    block_course_id: string | null;
}

export interface BlockLinkResult {
    person_id: string;
    status: "linked" | "unlinked" | "unchanged" | "error";
    block_course_id?: string | null;
    copied_grades: number;
    deleted_grades: number;
    message?: string | null;
}

// A course a student takes by blocks, with the student's block and the
// blocks it can take.
export interface StudentBlockCourse {
    course: BlockCourseRef;
    block: BlockCourseRef | null;
    blocks: BlockCandidate[];
}

export interface StudentBlockLinks {
    person_id: string;
    academic_year_id: string;
    courses: StudentBlockCourse[];
    // blocks the student is enrolled in that go to none of its courses
    unlinked_blocks: BlockCourseRef[];
}

// Bulk assignment: every student of the courses of a year and stage taken by
// blocks, with their block, and the blocks of that year and stage.
export interface StageBlockRow {
    person_id: string;
    name: string;
    role_type: string;
    course: BlockCourseRef & {
        position?: number | null;
        academic_program_id?: string | null;
        academic_modality_id?: string | null;
    };
    block: BlockCourseRef | null;
}

export interface StageBlockLinks {
    academic_year_id: string;
    academic_stage_id: string;
    rows: StageBlockRow[];
    blocks: BlockCandidate[];
}
