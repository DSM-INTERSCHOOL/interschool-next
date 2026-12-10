"use client";

import { ReactNode } from "react";

import { ReportCard, ReportCardColumn, ReportCardRow } from "@/interfaces/IAcademicReport";

// the rows' colors (as printed): a group's header, its average and the general one
const ROW_CLASS: Record<ReportCardRow["kind"], string> = {
    SECTION: "bg-base-200 font-semibold",
    SUBJECT: "",
    COURSE: "text-base-content/80 text-xs",
    SECTION_AVERAGE: "bg-info/10 font-semibold",
    GENERAL_AVERAGE: "bg-info/25 font-semibold",
};

const pathKey = (column: ReportCardColumn, level: number) =>
    column.groups
        .slice(0, level + 1)
        .map((step) => `${step.level}=${step.id}`)
        .join("|");

// The titles in levels: a term over its sub-terms (or its fields), each
// column's title from below the groups it's under.
function HeaderRows({ columns, levels }: { columns: ReportCardColumn[]; levels: number }) {
    const rows: ReactNode[][] = Array.from({ length: levels + 1 }, () => []);
    rows[0].push(
        <th key="subject" rowSpan={levels + 1} className="align-bottom">
            Asignatura
        </th>,
    );
    for (let row = 0; row <= levels; row++) {
        let i = 0;
        while (i < columns.length) {
            const column = columns[i];
            if (column.groups.length > row) {
                const key = pathKey(column, row);
                let span = 1;
                while (
                    i + span < columns.length &&
                    columns[i + span].groups.length > row &&
                    pathKey(columns[i + span], row) === key
                )
                    span++;
                rows[row].push(
                    <th key={`${row}:${key}`} colSpan={span} className="border-base-300 border-b text-center">
                        {column.groups[row].name}
                    </th>,
                );
                i += span;
            } else {
                if (column.groups.length === row) {
                    rows[row].push(
                        <th
                            key={`${row}:${column.id}`}
                            rowSpan={levels + 1 - row}
                            className={`text-center align-bottom ${column.kind === "FINAL" ? "bg-success/15" : ""}`}>
                            {column.label}
                        </th>,
                    );
                }
                i++;
            }
        }
    }
    return (
        <>
            {rows.map((cells, index) => (
                <tr key={index}>{cells}</tr>
            ))}
        </>
    );
}

// A boleta as it's printed: the subjects in rows (grouped, the sub-courses
// indented below their subject, the groups' averages and the general one),
// every term in columns (empty until published), the final column; then the comments.
export function ReportCardPreview({ card }: { card: ReportCard }) {
    const rows = card.rows ?? [];
    return (
        <div className="space-y-4">
            <div className="text-sm">
                <span className="font-medium">{card.header.student_name}</span>
                <span className="text-base-content/70">
                    {" "}
                    · Folio {card.header.person_id} · {card.header.group_name || card.header.group_id}
                    {card.provisional ? " · " : ""}
                </span>
                {card.provisional && <span className="badge badge-warning badge-sm">Provisional</span>}
            </div>
            <div className="border-base-300 rounded-box overflow-x-auto border">
                <table className="table-xs table">
                    <thead className="bg-base-200">
                        <HeaderRows columns={card.columns} levels={card.header_levels} />
                    </thead>
                    <tbody>
                        {rows.map((row, index) => (
                            <tr key={index} className={ROW_CLASS[row.kind]}>
                                <td style={{ paddingLeft: `${0.5 + row.depth * 1}rem` }}>{row.label}</td>
                                {card.columns.map((column) => {
                                    const cell = row.cells[column.id];
                                    return (
                                        <td
                                            key={column.id}
                                            className={`text-center ${cell?.failed ? "text-error" : ""} ${
                                                column.kind === "FINAL" &&
                                                (row.kind === "SUBJECT" || row.kind === "COURSE")
                                                    ? "bg-success/10 font-semibold"
                                                    : ""
                                            }`}
                                            title={
                                                column.kind === "FINAL" && cell?.source
                                                    ? cell.source === "RECORD"
                                                        ? "Calificación final del historial"
                                                        : "Promedio de los periodos mostrados"
                                                    : undefined
                                            }>
                                            {cell?.text ?? ""}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {(card.comments ?? []).length > 0 && (
                <div className="space-y-2 text-sm">
                    <h4 className="font-medium">Observaciones</h4>
                    {(card.comments ?? []).map((term) => (
                        <p key={term.term_id}>
                            <span className="font-medium">{term.description}.</span>{" "}
                            {term.items.map((item, index) => (
                                <span key={index}>
                                    <span className="font-medium">{item.subject}:</span> {item.text}{" "}
                                </span>
                            ))}
                        </p>
                    ))}
                </div>
            )}
        </div>
    );
}
