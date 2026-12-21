"use client";

import { Fragment, ReactNode } from "react";

import { ConcentrateColumn, ConcentratePage, ConcentrateRow, TermKind } from "@/interfaces/IAcademicReport";

// the row colors: the calculated and final terms, and the summary rows (as printed)
const KIND_CLASS: Record<TermKind, string> = {
    CAPTURADO: "",
    CALCULADO: "bg-warning/15",
    FINAL: "bg-success/15",
};

const shaded = (column: ConcentrateColumn) =>
    column.kind === "GENERAL"
        ? "bg-info/25 font-semibold"
        : column.kind === "AVERAGE"
          ? "bg-info/10 font-semibold"
          : "";

const pathKey = (column: ConcentrateColumn, level: number) =>
    column.groups
        .slice(0, level + 1)
        .map((step) => `${step.level}=${step.id ?? ""}`)
        .join("|");

// The headers in levels: each group's name over its columns (an academy over
// its categories, these over their subjects), each column's title starting
// below the groups it's under (an average right under the group it averages).
function HeaderRows({
    columns,
    levels,
    ranked,
    withGroup,
}: {
    columns: ConcentrateColumn[];
    levels: number;
    ranked: boolean;
    withGroup: boolean;
}) {
    const rows: ReactNode[][] = Array.from({ length: levels + 1 }, () => []);
    const fixed = (label: string, key: string, className = "") => (
        <th key={key} rowSpan={levels + 1} className={`align-bottom ${className}`}>
            {label}
        </th>
    );
    rows[0].push(fixed("No.", "no"), fixed("Folio", "folio"), fixed("Alumno", "name"));
    if (withGroup) rows[0].push(fixed("Grupo", "group"));
    rows[0].push(fixed("Periodo", "term"));
    for (let row = 0; row <= levels; row++) {
        let i = 0;
        while (i < columns.length) {
            const column = columns[i];
            if (column.groups.length > row) {
                // a group's name over its columns
                const key = pathKey(column, row);
                let span = 1;
                while (
                    i + span < columns.length &&
                    columns[i + span].groups.length > row &&
                    pathKey(columns[i + span], row) === key
                )
                    span++;
                rows[row].push(
                    <th key={`${row}-${key}`} colSpan={span} className="border-base-300 border-l text-center">
                        {column.groups[row].name}
                    </th>,
                );
                i += span;
                continue;
            }
            if (column.groups.length === row) {
                rows[row].push(
                    <th
                        key={column.id}
                        rowSpan={levels + 1 - row}
                        title={column.name}
                        className={`border-base-300 border-l text-center align-bottom ${shaded(column)}`}>
                        {column.label}
                    </th>,
                );
            }
            i++;
        }
    }
    rows[0].push(fixed("Reprob.", "failed", "text-center"));
    if (ranked) rows[0].push(fixed("Lugar", "rank", "text-center"));
    return (
        <>
            {rows.map((cells, index) => (
                <tr key={index}>{cells}</tr>
            ))}
        </>
    );
}

// A concentrado's page as it's printed: a row per student and term, the
// subjects' grades (red when failing), each group's average and the general
// one shaded, and each term's summary (average and failed per column).
export function ConcentratePreview({
    page,
    levels,
    ranked,
}: {
    page: ConcentratePage;
    levels: number;
    ranked: boolean;
}) {
    const columns = page.columns;
    // a block's sheet: its students of every group
    const withGroup = !!page.header.is_block;
    const rows = page.rows ?? [];
    const terms = new Map(page.terms.map((term) => [term.term_id, term]));
    const termName = (id: string) => terms.get(id)?.description || id;
    const firstOfStudent = (row: ConcentrateRow, index: number) =>
        index === 0 || rows[index - 1].person_id !== row.person_id;

    return (
        <div className="border-base-300 rounded-box max-h-[70vh] overflow-auto border">
            <table className="table-xs table-pin-rows table">
                <thead className="bg-base-200 text-[11px]">
                    <HeaderRows columns={columns} levels={levels} ranked={ranked} withGroup={withGroup} />
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr
                            key={`${row.person_id}-${row.term_id}`}
                            className={`${KIND_CLASS[row.term_kind]} ${firstOfStudent(row, index) && index > 0 ? "border-base-300 border-t" : ""}`}>
                            <td className="text-right">{firstOfStudent(row, index) ? row.number : ""}</td>
                            <td>{firstOfStudent(row, index) ? row.person_id : ""}</td>
                            <td className="whitespace-nowrap">{firstOfStudent(row, index) ? row.student_name : ""}</td>
                            {withGroup && (
                                <td className="whitespace-nowrap">
                                    {firstOfStudent(row, index) ? (row.student_group ?? "") : ""}
                                </td>
                            )}
                            <td className="whitespace-nowrap">{termName(row.term_id)}</td>
                            {columns.map((column) => {
                                const cell = row.cells[column.id];
                                return (
                                    <td
                                        key={column.id}
                                        className={`border-base-300 border-l text-center whitespace-nowrap ${row.term_kind === "CAPTURADO" ? shaded(column) : column.kind !== "SUBJECT" ? "font-semibold" : ""} ${cell?.failed ? "text-error" : ""}`}>
                                        {cell?.text ?? ""}
                                    </td>
                                );
                            })}
                            <td className={`text-center ${row.failed > 0 ? "text-error" : ""}`}>{row.failed}</td>
                            {ranked && <td className="text-center">{row.rank ?? ""}</td>}
                        </tr>
                    ))}
                    {(page.summary ?? []).map((summary) => (
                        <Fragment key={`${summary.kind}-${summary.term_id}`}>
                            <tr className="bg-primary/10 font-semibold">
                                <td colSpan={withGroup ? 4 : 3}>{summary.label}</td>
                                <td className="whitespace-nowrap">{termName(summary.term_id)}</td>
                                {columns.map((column) => (
                                    <td key={column.id} className="border-base-300 border-l text-center">
                                        {summary.cells[column.id]?.text ?? ""}
                                    </td>
                                ))}
                                <td className="text-center">{summary.failed ?? ""}</td>
                                {ranked && <td></td>}
                            </tr>
                        </Fragment>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
