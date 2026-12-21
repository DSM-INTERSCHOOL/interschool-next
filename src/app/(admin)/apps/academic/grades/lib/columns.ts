import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";

import { GRADE_COLUMNS } from "../constants";
import { CaptureMode, SheetNode, isEditable } from "./sheet";

// The columns of the capture of a course: its own fields and, when it is
// calculated, the fields of each leaf right below it (sub-courses or records
// with nothing below). Shared by the screen and the Excel file.

// One course of the row and its fields.
export interface ColumnGroup {
    node: SheetNode;
    label: string;
    own: boolean;
}

export interface Column {
    key: string;
    node: SheetNode;
    attribute: GradeAttributeKey;
    label: string;
    title: string;
    editable: boolean;
    first: boolean; // first column of its group
}

export const isLeaf = (node: SheetNode) => node.children.length === 0 && node.records.length === 0;

export const groupLabel = (node: SheetNode) =>
    node.course.record_number != null && node.course.record_number !== ""
        ? `Registro ${node.course.record_number}`
        : node.course.name;

// Courses right below `node`: records first, then sub-courses.
export const coursesBelow = (node: SheetNode) => [...node.records, ...node.children];

export const buildColumns = (
    current: SheetNode,
    fields: GradeAttributeKey[],
    modeOf: (node: SheetNode) => CaptureMode,
    // A course whose fields can't be typed in (read only, or below a course graded directly).
    locked: (node: SheetNode) => boolean,
): { groups: ColumnGroup[]; columns: Column[] } => {
    // A course graded directly ignores what is below it.
    const leaves = modeOf(current) === "direct" ? [] : coursesBelow(current).filter(isLeaf);
    const groups: ColumnGroup[] = [
        { node: current, label: current.course.name, own: true },
        ...leaves.map((node) => ({ node, label: groupLabel(node), own: false })),
    ];
    // The same fields, in the same order, for every course of the row.
    const shown = GRADE_COLUMNS.filter(({ key }) => fields.includes(key));
    const columns = groups.flatMap(({ node, label }) =>
        shown.map<Column>(({ key, label: fieldLabel }, index) => ({
            key: `${node.course.course_id}-${key}`,
            node,
            attribute: key,
            label: fieldLabel,
            title: `${label} · ${fieldLabel}`,
            editable: !locked(node) && isEditable(modeOf(node)),
            first: index === 0,
        })),
    );
    return { groups, columns };
};
