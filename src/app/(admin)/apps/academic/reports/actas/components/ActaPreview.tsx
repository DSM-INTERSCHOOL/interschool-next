import { Fragment, useMemo } from "react";

import { AcademicDataset, ReportRow, SubcourseColumn, TermColumn } from "@/interfaces/IAcademicReport";

const cell = (value: unknown) => (value === null || value === undefined ? "" : String(value));

// An acta as it's printed: each student with their terms below
// (STUDENT_TERMS) or each term with its students (TERM_STUDENTS), one column
// per grade column of the format. A course with its sub-courses as columns
// (shape COLUMNS): see SubcourseColumnsPreview; its whole tree (TREE): see
// TreePreview. A row per student with the terms as columns (TERM_COLUMNS):
// see TermColumnsPreview.
export function ActaPreview({ dataset }: { dataset: AcademicDataset }) {
    if (dataset.shape === "TERM_COLUMNS") return <TermColumnsPreview dataset={dataset} />;
    if (dataset.shape === "COLUMNS") return <SubcourseColumnsPreview dataset={dataset} />;
    if (dataset.shape === "TREE") return <TreePreview dataset={dataset} />;
    return <RowsPreview dataset={dataset} />;
}

// A course with its immediate children as columns (as the capture sheet), and
// the course's own grade last; with every term, each student has a row per term.
function SubcourseColumnsPreview({ dataset }: { dataset: AcademicDataset }) {
    const group = dataset.groups[0];
    if (!group) return <p className="text-base-content/60 py-4 text-center">Sin datos.</p>;
    const children = group.header.subcourses ?? [];
    const fields = dataset.columns;
    const many = fields.length > 1;
    const allTerms = dataset.term === "ALL";
    const provisional = new Set(group.terms.filter((t) => t.status !== "CERRADO").map((t) => t.term_id));
    const rows = group.rows ?? [];
    const studentTitle = (row: ReportRow) =>
        `${row.number}. ${row.student_name}` +
        (group.header.divisible && row.specialty ? ` · ${row.specialty}` : "") +
        (group.header.is_block && row.student_group ? ` · Grupo ${row.student_group}` : "");

    return (
        <div className="border-base-300 rounded-box max-h-[70vh] overflow-auto border">
            <table className="table-xs table-pin-rows table">
                <thead className="bg-base-200">
                    <tr>
                        <th rowSpan={many ? 2 : 1}>Alumno</th>
                        {allTerms && <th rowSpan={many ? 2 : 1}>Periodo</th>}
                        {children.map((child) => (
                            <th
                                key={child.course_id}
                                colSpan={fields.length}
                                className="border-base-300 border-l text-center">
                                {child.label}
                            </th>
                        ))}
                        <th colSpan={fields.length} className="bg-info/15 border-base-300 border-l text-center">
                            Curso
                        </th>
                        <th rowSpan={many ? 2 : 1}></th>
                    </tr>
                    {many && (
                        <tr>
                            {[...children.map((child) => child.course_id), "own"].map((key) =>
                                fields.map((field, index) => (
                                    <th
                                        key={`${key}-${field.field}`}
                                        className={`text-center font-normal ${index === 0 ? "border-base-300 border-l" : ""} ${key === "own" ? "bg-info/15" : ""}`}>
                                        {field.label}
                                    </th>
                                )),
                            )}
                        </tr>
                    )}
                </thead>
                <tbody>
                    {rows.map((row, i) => {
                        const first = i === 0 || rows[i - 1].person_id !== row.person_id;
                        return (
                            <tr
                                key={`${row.person_id}-${row.term_id}`}
                                className={first && i > 0 ? "border-t-base-300" : ""}>
                                <td className={first ? "font-medium" : ""}>{first ? studentTitle(row) : ""}</td>
                                {allTerms && <td>{cell(row.term_description || row.term_id)}</td>}
                                {children.map((child) =>
                                    fields.map((field, index) => (
                                        <td
                                            key={`${child.course_id}-${field.field}`}
                                            className={`text-center ${index === 0 ? "border-base-300 border-l" : ""}`}>
                                            {cell(row.cells?.[child.course_id]?.[field.field])}
                                        </td>
                                    )),
                                )}
                                {fields.map((field, index) => (
                                    <td
                                        key={`own-${field.field}`}
                                        className={`bg-info/10 text-center font-medium ${index === 0 ? "border-base-300 border-l" : ""}`}>
                                        {cell(row.own?.[field.field])}
                                    </td>
                                ))}
                                <td>
                                    {provisional.has(String(row.term_id)) && (
                                        <span className="badge badge-warning badge-xs">provisional</span>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

interface TitleCell {
    key: string;
    label: string;
    colSpan: number;
    rowSpan: number;
    own: boolean;
}

// The header of an acta with the terms as columns: a row per level of titles
// (the parent term, the term, the course), each over the consecutive columns
// that have it; a column's own title down to the last row.
function termHeader(columns: TermColumn[]) {
    const depth = Math.max(0, ...columns.map((column) => column.groups.length));
    const rows: TitleCell[][] = Array.from({ length: depth + 1 }, () => []);
    for (let level = 0; level <= depth; level++) {
        let i = 0;
        while (i < columns.length) {
            const column = columns[i];
            if (column.groups.length > level) {
                const id = column.groups[level].id;
                let j = i + 1;
                let own = column.own;
                while (j < columns.length && columns[j].groups[level]?.id === id) {
                    own = own && columns[j].own;
                    j++;
                }
                rows[level].push({
                    key: `${level}-${i}`,
                    label: column.groups[level].name,
                    colSpan: j - i,
                    rowSpan: 1,
                    own,
                });
                i = j;
            } else {
                if (column.groups.length === level) {
                    rows[level].push({
                        key: column.id,
                        label: column.label,
                        colSpan: 1,
                        rowSpan: depth - level + 1,
                        own: column.own,
                    });
                }
                i++;
            }
        }
    }
    return rows;
}

// A row per student, the terms as columns (as the boleta): each term's
// fields (with sub-courses as columns, each child's and the course's), then
// the average and the final.
function TermColumnsPreview({ dataset }: { dataset: AcademicDataset }) {
    const group = dataset.groups[0];
    const columns = useMemo(() => group?.columns ?? [], [group]);
    const header = useMemo(() => termHeader(columns), [columns]);
    if (!group) return <p className="text-base-content/60 py-4 text-center">Sin datos.</p>;
    const rows = group.rows ?? [];
    const studentTitle = (row: ReportRow) =>
        `${row.number}. ${row.student_name}` +
        (group.header.divisible && row.specialty ? ` · ${row.specialty}` : "") +
        (group.header.is_block && row.student_group ? ` · Grupo ${row.student_group}` : "");
    const provisional = group.terms.filter((t) => t.status !== "CERRADO");

    return (
        <div className="space-y-2">
            {provisional.length > 0 && (
                <p className="text-base-content/60 text-xs">
                    <span className="badge badge-warning badge-xs mr-1">provisional</span>
                    {provisional.map((term) => term.description || term.term_id).join(", ")}
                </p>
            )}
            <div className="border-base-300 rounded-box max-h-[70vh] overflow-auto border">
                <table className="table-xs table">
                    <thead className="bg-base-200">
                        {header.map((cells, level) => (
                            <tr key={level}>
                                {level === 0 && <th rowSpan={header.length}>Alumno</th>}
                                {cells.map((title) => (
                                    <th
                                        key={title.key}
                                        colSpan={title.colSpan}
                                        rowSpan={title.rowSpan}
                                        className={`border-base-300 border-l text-center ${title.own ? "bg-info/15" : ""}`}>
                                        {title.label}
                                    </th>
                                ))}
                            </tr>
                        ))}
                    </thead>
                    <tbody>
                        {rows.map((row) => {
                            const failed = new Set(row.failed ?? []);
                            return (
                                <tr key={row.person_id}>
                                    <td className="whitespace-nowrap">{studentTitle(row)}</td>
                                    {columns.map((column) => (
                                        <td
                                            key={column.id}
                                            title={
                                                row.final_source?.[column.id] === "COMPUTED"
                                                    ? "Sin calificación final: el promedio"
                                                    : undefined
                                            }
                                            className={`border-base-300 border-l ${column.text ? "" : "text-center"} ${column.own ? "bg-info/10 font-medium" : ""} ${failed.has(column.id) ? "text-error" : ""} ${row.final_source?.[column.id] === "COMPUTED" ? "italic" : ""}`}>
                                            {cell(row.values?.[column.id])}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

interface TreeHead {
    key: string;
    label: string;
    start: number;
    colSpan: number;
    rowSpan: number;
    own: boolean;
}

// The header of a whole tree, as the Excel has it: a row per level, each
// course over its children's columns and its own ("Curso", after them), a
// leaf down to the last level; its columns (null: the root's own).
function treeLayout(nodes: SubcourseColumn[], root: string, fields: number) {
    const below = new Map<string, SubcourseColumn[]>();
    for (const node of nodes) {
        const parent = node.parent_course_id ?? "";
        below.set(parent, [...(below.get(parent) ?? []), node]);
    }
    const depth = Math.max(0, ...nodes.map((node) => node.level ?? 1));
    const rows: TreeHead[][] = Array.from({ length: depth + 1 }, () => []);
    const columns: { courseId: string | null; own: boolean }[] = [];
    const walk = (courseId: string | null, label: string, level: number) => {
        const children = below.get(courseId ?? "") ?? [];
        const start = columns.length;
        for (const child of children) walk(child.course_id, child.label, level + 1);
        const ownStart = columns.length;
        columns.push({ courseId, own: children.length > 0 });
        const key = courseId ?? "root";
        if (children.length === 0) {
            rows[level].push({ key, label, start, colSpan: fields, rowSpan: depth - level + 1, own: false });
        } else {
            rows[level].push({ key, label, start, colSpan: (columns.length - start) * fields, rowSpan: 1, own: false });
            rows[level + 1].push({
                key: `${key}-own`,
                label: "Curso",
                start: ownStart,
                colSpan: fields,
                rowSpan: depth - level,
                own: true,
            });
        }
    };
    walk(null, root, 0);
    rows.forEach((row) => row.sort((a, b) => a.start - b.start));
    return { rows, columns };
}

// A root course with its whole tree as columns (shape TREE, printed only in
// Excel); each student with a row per term.
function TreePreview({ dataset }: { dataset: AcademicDataset }) {
    const group = dataset.groups[0];
    const fields = dataset.columns;
    const layout = useMemo(
        () =>
            treeLayout(
                group?.header.subcourses ?? [],
                group?.header.subject_name || group?.header.course_name || "Curso",
                fields.length,
            ),
        [group, fields.length],
    );
    if (!group) return <p className="text-base-content/60 py-4 text-center">Sin datos.</p>;
    const many = fields.length > 1;
    const headRows = layout.rows.length + (many ? 1 : 0);
    const provisional = new Set(group.terms.filter((t) => t.status !== "CERRADO").map((t) => t.term_id));
    const rows = group.rows ?? [];
    const studentTitle = (row: ReportRow) =>
        `${row.number}. ${row.student_name}` +
        (group.header.divisible && row.specialty ? ` · ${row.specialty}` : "") +
        (group.header.is_block && row.student_group ? ` · Grupo ${row.student_group}` : "");

    return (
        <div className="border-base-300 rounded-box max-h-[70vh] overflow-auto border">
            <table className="table-xs table">
                <thead className="bg-base-200">
                    {layout.rows.map((heads, level) => (
                        <tr key={level}>
                            {level === 0 && (
                                <>
                                    <th rowSpan={headRows}>Alumno</th>
                                    <th rowSpan={headRows}>Periodo</th>
                                </>
                            )}
                            {heads.map((head) => (
                                <th
                                    key={head.key}
                                    colSpan={head.colSpan}
                                    rowSpan={head.rowSpan}
                                    className={`border-base-300 border-l text-center ${head.own ? "bg-info/15" : ""}`}>
                                    {head.label}
                                </th>
                            ))}
                            {level === 0 && <th rowSpan={headRows}></th>}
                        </tr>
                    ))}
                    {many && (
                        <tr>
                            {layout.columns.map((column, i) =>
                                fields.map((field, index) => (
                                    <th
                                        key={`${i}-${field.field}`}
                                        className={`text-center font-normal ${index === 0 ? "border-base-300 border-l" : ""} ${column.own ? "bg-info/15" : ""}`}>
                                        {field.label}
                                    </th>
                                )),
                            )}
                        </tr>
                    )}
                </thead>
                <tbody>
                    {rows.map((row, i) => {
                        const first = i === 0 || rows[i - 1].person_id !== row.person_id;
                        return (
                            <tr key={`${row.person_id}-${row.term_id}`}>
                                <td className={`whitespace-nowrap ${first ? "font-medium" : ""}`}>
                                    {first ? studentTitle(row) : ""}
                                </td>
                                <td>{cell(row.term_description || row.term_id)}</td>
                                {layout.columns.map((column, c) =>
                                    fields.map((field, index) => (
                                        <td
                                            key={`${c}-${field.field}`}
                                            className={`text-center ${index === 0 ? "border-base-300 border-l" : ""} ${column.own ? "bg-info/10 font-medium" : ""}`}>
                                            {cell(
                                                column.courseId === null
                                                    ? row.own?.[field.field]
                                                    : row.cells?.[column.courseId]?.[field.field],
                                            )}
                                        </td>
                                    )),
                                )}
                                <td>
                                    {provisional.has(String(row.term_id)) && (
                                        <span className="badge badge-warning badge-xs">provisional</span>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

function RowsPreview({ dataset }: { dataset: AcademicDataset }) {
    const group = dataset.groups[0];
    const rows = useMemo(() => group?.rows ?? [], [group]);
    const byTerm = dataset.layout === "TERM_STUDENTS";
    const manyCourses = useMemo(() => new Set(rows.map((row) => row.course_id)).size > 1, [rows]);
    const header = group?.header;
    // a divisible course's acta: each student's specialty; a block's: their group
    const studentTitle = (row: ReportRow) =>
        `${row.number}. ${row.student_name}` +
        (header?.divisible && row.specialty ? ` · ${row.specialty}` : "") +
        (header?.is_block && row.student_group ? ` · Grupo ${row.student_group}` : "");
    const provisional = new Set((group?.terms ?? []).filter((t) => t.status !== "CERRADO").map((t) => t.term_id));

    // the rows, in blocks: a student's (or a term's)
    const blocks = useMemo(() => {
        const found: { key: string; title: string; rows: ReportRow[] }[] = [];
        for (const row of rows) {
            const key = byTerm ? String(row.term_id) : `${row.person_id}`;
            let block = found[found.length - 1];
            if (!block || block.key !== key) {
                block = {
                    key,
                    title: byTerm ? cell(row.term_description || row.term_id) : studentTitle(row),
                    rows: [],
                };
                found.push(block);
            }
            block.rows.push(row);
        }
        return found;
    }, [rows, byTerm]);

    if (!group) return <p className="text-base-content/60 py-4 text-center">Sin datos.</p>;
    const span = 2 + (manyCourses ? 1 : 0) + dataset.columns.length;

    return (
        <div className="border-base-300 rounded-box max-h-[70vh] overflow-auto border">
            <table className="table-xs table-pin-rows table">
                <thead className="bg-base-200">
                    <tr>
                        <th>{byTerm ? "Alumno" : "Periodo"}</th>
                        {manyCourses && <th>Materia</th>}
                        {dataset.columns.map((column) => (
                            <th key={column.field} className="text-center">
                                {column.label}
                            </th>
                        ))}
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    {blocks.map((block) => (
                        <Fragment key={block.key}>
                            <tr className="bg-base-200/50">
                                <td colSpan={span} className="font-medium">
                                    {block.title}
                                </td>
                            </tr>
                            {block.rows.map((row, i) => (
                                <tr key={`${block.key}-${row.course_id}-${row.term_id}-${row.person_id}-${i}`}>
                                    <td className="pl-6">
                                        {byTerm ? studentTitle(row) : cell(row.term_description || row.term_id)}
                                    </td>
                                    {manyCourses && <td>{row.course_name}</td>}
                                    {dataset.columns.map((column) => (
                                        <td key={column.field} className="text-center">
                                            {cell(row[column.field])}
                                        </td>
                                    ))}
                                    <td>
                                        {provisional.has(String(row.term_id)) && (
                                            <span className="badge badge-warning badge-xs">provisional</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </Fragment>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
