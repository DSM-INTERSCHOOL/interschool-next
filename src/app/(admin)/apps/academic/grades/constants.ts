import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";

export const GRADES_PATH = "/apps/academic/grades";

// The grade fields in the order the capture shows them.
export const GRADE_COLUMNS: { key: GradeAttributeKey; label: string }[] = [
    { key: "mark", label: "Calificación" },
    { key: "absence", label: "Faltas" },
    { key: "behavior", label: "Disciplina" },
    { key: "extra1", label: "Extra 1" },
    { key: "extra2", label: "Extra 2" },
    { key: "extra3", label: "Extra 3" },
    { key: "note", label: "Notas" },
    { key: "feedback", label: "Retroalimentación" },
];

// The fields of free text (wide, not numbers).
export const TEXT_COLUMNS: GradeAttributeKey[] = ["note", "feedback"];
export const isTextColumn = (attribute: GradeAttributeKey) => TEXT_COLUMNS.includes(attribute);

// Shown until the user picks others.
export const DEFAULT_COLUMNS: GradeAttributeKey[] = ["mark", "absence"];
