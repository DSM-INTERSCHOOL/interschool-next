import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";

import { GRADE_ATTRIBUTES } from "../curriculums/constants";

export const GRADES_PATH = "/apps/academic/grades";

export const GRADE_COLUMNS = GRADE_ATTRIBUTES;

// Shown by default; the rest appear on demand or when they hold data.
export const DEFAULT_COLUMNS: GradeAttributeKey[] = ["mark", "absence", "behavior"];
