import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";
import { GradeSheet, SheetCourse, SheetGrade, SheetRelation } from "@/interfaces/IGrade";

import { GRADE_COLUMNS } from "../constants";

// The grade capture model: a course tree where records (REGISTRO) are
// shown as columns of their parent, not as tree nodes.

export const ATTRIBUTE_KEYS: GradeAttributeKey[] = GRADE_COLUMNS.map(({ key }) => key);

export type Values = Record<GradeAttributeKey, string>;

export const emptyValues = (): Values => Object.fromEntries(ATTRIBUTE_KEYS.map((key) => [key, ""])) as Values;

export interface SheetNode {
    course: SheetCourse;
    relation: SheetRelation | null; // to the parent
    parentId: string | null;
    depth: number;
    children: SheetNode[]; // sub-courses, records excluded
    records: SheetNode[]; // records, by number
}

export const isRecord = (course: SheetCourse, relation: SheetRelation | null) =>
    course.subject_type === "REGISTRO" ||
    (course.record_number != null && course.record_number !== "") ||
    relation?.association_type === "REGISTRO";

const naturalCompare = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });

const byPosition = (a: SheetNode, b: SheetNode) =>
    (a.course.position ?? 0) - (b.course.position ?? 0) ||
    naturalCompare(a.course.name ?? "", b.course.name ?? "") ||
    naturalCompare(a.course.course_id, b.course.course_id);

const byRecordNumber = (a: SheetNode, b: SheetNode) =>
    Number(a.course.record_number ?? 0) - Number(b.course.record_number ?? 0) ||
    naturalCompare(a.course.course_id, b.course.course_id);

export interface SheetTree {
    root: SheetNode;
    byId: Map<string, SheetNode>;
}

export const buildTree = (sheet: GradeSheet): SheetTree | null => {
    const relationOf = new Map(sheet.relations.map((relation) => [relation.child_id, relation]));
    const byId = new Map<string, SheetNode>();
    sheet.courses.forEach((course) =>
        byId.set(course.course_id, {
            course,
            relation: relationOf.get(course.course_id) ?? null,
            parentId: relationOf.get(course.course_id)?.parent_id ?? null,
            depth: 0,
            children: [],
            records: [],
        }),
    );
    const root = byId.get(sheet.course_id);
    if (!root) return null;
    // The sheet's course may be a sub-course (a teacher's): it is the root here.
    root.parentId = null;

    byId.forEach((node) => {
        if (!node.parentId || node === root) return;
        const parent = byId.get(node.parentId);
        if (!parent) return;
        (isRecord(node.course, node.relation) ? parent.records : parent.children).push(node);
    });

    const visit = (node: SheetNode, depth: number) => {
        node.depth = depth;
        node.children.sort(byPosition);
        node.records.sort(byRecordNumber);
        node.children.forEach((child) => visit(child, depth + 1));
        node.records.forEach((record) => visit(record, depth + 1));
    };
    visit(root, 0);
    return { root, byId };
};

// Path from the root to the node (both included).
export const pathTo = (tree: SheetTree, courseId: string): SheetNode[] => {
    const path: SheetNode[] = [];
    let node = tree.byId.get(courseId);
    while (node) {
        path.unshift(node);
        node = node.parentId ? tree.byId.get(node.parentId) : undefined;
    }
    return path;
};

export const descendants = (node: SheetNode): SheetNode[] =>
    [...node.children, ...node.records].flatMap((child) => [child, ...descendants(child)]);

// ---------------------------------------------------------------- grades

export const gradeKey = (courseId: string, personId: string) => `${courseId}|${personId}`;

export const indexGrades = (grades: SheetGrade[]) => {
    const index = new Map<string, SheetGrade>();
    grades.forEach((grade) => index.set(gradeKey(grade.course_id, grade.person_id), grade));
    return index;
};

export const toValues = (grade?: SheetGrade): Values =>
    Object.fromEntries(ATTRIBUTE_KEYS.map((key) => [key, grade?.[key] ?? ""])) as Values;

// ----------------------------------------------------------- editability

// How a course's grade is obtained in this term:
//   "direct": captured on the course (it has nothing below it, or it was
//             switched to direct capture, ignoring its sub-courses);
//   "calculated": comes from its sub-courses or records.
export type CaptureMode = "direct" | "calculated";

// A course with sub-courses or records is calculated by default. It counts as
// direct when it already has its own grades and nothing below it has any:
// it was graded directly (old data, or after "capturar directo").
export const captureMode = (
    node: SheetNode,
    grades: Map<string, SheetGrade>,
    directOverrides: Set<string>,
): CaptureMode => {
    if (node.children.length === 0 && node.records.length === 0) return "direct";
    if (directOverrides.has(node.course.course_id)) return "direct";
    const below = descendants(node).map((child) => child.course.course_id);
    const prefixes = [node.course.course_id, ...below].map((id) => `${id}|`);
    let own = false;
    for (const key of grades.keys()) {
        if (key.startsWith(prefixes[0])) own = true;
        else if (prefixes.some((prefix) => key.startsWith(prefix))) return "calculated";
    }
    return own ? "direct" : "calculated";
};

// Whether a course's fields are typed in. A parent course (with sub-courses
// or records) is read-only in every field unless it is graded directly.
export const isEditable = (mode: CaptureMode) => mode === "direct";

// ------------------------------------------------------------ validation

export interface GradeBounds {
    min: number;
    passing: number;
    max: number;
}

export type CellIssue = { level: "error" | "warning"; message: string } | null;

const isNumber = (value: string) => value.trim() !== "" && !Number.isNaN(Number(value));

// Mark: within the curriculum's range. Absences: a whole number >= 0.
export const checkCell = (key: GradeAttributeKey, raw: string, bounds: GradeBounds | null): CellIssue => {
    const value = raw.trim();
    if (!value) return null;
    if (key === "mark" && bounds) {
        if (!isNumber(value)) return { level: "warning", message: "No es un número" };
        const mark = Number(value);
        if (mark < bounds.min || mark > bounds.max)
            return { level: "error", message: `Debe estar entre ${bounds.min} y ${bounds.max}` };
    }
    if (key === "absence" && !/^\d+$/.test(value)) return { level: "error", message: "Debe ser un entero ≥ 0" };
    return null;
};

export const isFailing = (key: GradeAttributeKey, value: string, bounds: GradeBounds | null) =>
    key === "mark" && !!bounds && isNumber(value) && Number(value) < bounds.passing;

// "8.0" -> "8", "8.25" stays: calculated values come as floats.
export const formatValue = (value: string) => {
    if (!isNumber(value)) return value;
    const number = Number(value);
    return Number.isInteger(number) ? String(number) : String(Math.round(number * 100) / 100);
};
