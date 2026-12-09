import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";
import { SheetStudent } from "@/interfaces/IGrade";
import { XlsxCell, XlsxSheet, XlsxValidation, cellRef, columnIndex, columnName, readXlsx, writeXlsx } from "@/lib/xlsx";

import { GRADE_COLUMNS, isTextColumn } from "../constants";
import { Column, ColumnGroup } from "./columns";
import { MarkFormat, allowedMarks, markLegend } from "./gradeFormat";
import { ATTRIBUTE_KEYS, SheetNode } from "./sheet";

// The Excel file of a grade capture: the same row and columns as the screen
// (the current course, its leaves and the fields shown), to fill in outside
// the system and load back into the screen, where it is reviewed and saved.
//
// Sheet "Calificaciones":
//   title, course data and instructions;
//   the course name over its fields (when the row has more than one course);
//   the course key (course_id) of each column;
//   the field names, with "#", "ID alumno" and "Alumno";
//   one row per student. Grey cells are calculated and ignored when loading.
// Hidden sheet "_info": what the file belongs to and the course and field of
// every column, so loading does not depend on the visible headers.

const FORMAT = "interschool.grade-capture";
const VERSION = "1";
const MAIN_SHEET = "Calificaciones";
const INFO_SHEET = "_info";
const FIXED_COLUMNS = 3; // #, ID alumno, Alumno
const PERSON_COLUMN = 1;

const fieldLabel = (attribute: GradeAttributeKey) => GRADE_COLUMNS.find(({ key }) => key === attribute)?.label ?? "";

const isNumeric = (value: string) => value.trim() !== "" && !Number.isNaN(Number(value));

const isNumericField = (attribute: GradeAttributeKey) => attribute === "mark" || attribute === "absence";

export interface GradeFileInput {
    schoolId: string | number;
    sheetCourseId: string; // the course the capture was opened on
    termId: string;
    termLabel: string;
    current: SheetNode;
    groups: ColumnGroup[];
    columns: Column[];
    students: SheetStudent[];
    valueOf: (courseId: string, personId: string, attribute: GradeAttributeKey) => string;
    formatOf: (courseId: string) => MarkFormat; // how each course's mark is captured
}

export const gradeFileName = ({ current, termLabel }: Pick<GradeFileInput, "current" | "termLabel">) =>
    `Calificaciones ${current.course.group_id ?? ""} ${current.course.name} ${termLabel}`
        .replace(/[\\/:*?"<>|]+/g, " ")
        .replace(/\s+/g, " ")
        .trim() + ".xlsx";

export const buildGradeFile = (input: GradeFileInput): Blob => {
    const { current, groups, columns, students, valueOf, formatOf, termLabel } = input;
    const legend = markLegend(formatOf(current.course.course_id));
    const oneGroup = groups.length === 1;
    const teachers = (current.course.teachers ?? []).map((teacher) => teacher.name).join(", ");

    const rows: (XlsxCell | null)[][] = [
        [{ value: current.course.name, style: "title" }],
        [
            {
                value: [
                    `Grupo ${current.course.group_id ?? ""}`,
                    `Periodo ${termLabel}`,
                    legend || null,
                    teachers || null,
                ]
                    .filter(Boolean)
                    .join(" · "),
                style: "muted",
            },
        ],
        [
            {
                value:
                    "Captura en las celdas blancas. Las grises se calculan y se ignoran al cargar el archivo. " +
                    "La hoja está protegida: solo las celdas blancas se pueden editar.",
                style: "muted",
            },
        ],
        [],
    ];
    const merges: string[] = [];

    // Course names over their fields.
    if (!oneGroup) {
        const groupRow: (XlsxCell | null)[] = [
            { value: "", style: "header" },
            { value: "", style: "header" },
            { value: "", style: "header" },
        ];
        groups.forEach(({ node, label }) => {
            const span = columns.filter((column) => column.node === node).length;
            const start = groupRow.length;
            groupRow.push({ value: label, style: "header" });
            for (let i = 1; i < span; i++) groupRow.push({ value: "", style: "header" });
            if (span > 1) merges.push(`${cellRef(rows.length, start)}:${cellRef(rows.length, start + span - 1)}`);
        });
        rows.push(groupRow);
    }
    // Course keys, then field names.
    rows.push([
        { value: "", style: "key" },
        { value: "", style: "key" },
        { value: "Clave del curso", style: "key" },
        ...columns.map<XlsxCell>((column) => ({ value: column.node.course.course_id, style: "key" })),
    ]);
    rows.push([
        { value: "#", style: "header" },
        { value: "ID alumno", style: "header" },
        { value: "Alumno", style: "header" },
        ...columns.map<XlsxCell>((column) => ({
            value: column.editable ? column.label : `${column.label} (calculado)`,
            style: "header",
        })),
    ]);
    const firstDataRow = rows.length;

    students.forEach((student, index) => {
        rows.push([
            { value: index + 1, style: "cell" },
            { value: student.person_id, style: "cell" }, // text: keeps leading zeros
            { value: student.person_name, style: "cell" },
            ...columns.map<XlsxCell>((column) => {
                const value = valueOf(column.node.course.course_id, student.person_id, column.attribute).trim();
                const numeric = isNumericField(column.attribute) && isNumeric(value);
                return {
                    value: numeric ? Number(value) : value,
                    style: !column.editable ? "calculated" : isTextColumn(column.attribute) ? "inputText" : "input",
                };
            }),
        ]);
    });

    // The scale and whole absences, checked by the spreadsheet as they are typed.
    const validations: XlsxValidation[] = [];
    if (students.length > 0) {
        columns.forEach((column, index) => {
            if (!column.editable) return;
            const col = FIXED_COLUMNS + index;
            const range = `${cellRef(firstDataRow, col)}:${cellRef(firstDataRow + students.length - 1, col)}`;
            const format = formatOf(column.node.course.course_id);
            const allowed = allowedMarks(format);
            // Letters: one of the list. Numbers: the scale, unless special
            // marks ("NP") can be typed too (a cell takes a number or a list,
            // not both); then they are checked when the file is loaded.
            if (column.attribute === "mark" && allowed)
                validations.push({
                    type: "list",
                    formula1: `"${allowed.join(",")}"`,
                    range,
                    error: `Captura una de: ${allowed.join(", ")}`,
                });
            else if (column.attribute === "mark" && format.bounds && format.specials.length === 0)
                validations.push({
                    // Whole numbers only: Excel refuses decimals too.
                    type: format.decimals === 0 ? "whole" : "decimal",
                    operator: "between",
                    formula1: format.bounds.min,
                    formula2: format.bounds.max,
                    range,
                    error: `La calificación debe estar entre ${format.bounds.min} y ${format.bounds.max}`,
                });
            if (column.attribute === "absence")
                validations.push({
                    type: "whole",
                    operator: "greaterThanOrEqual",
                    formula1: 0,
                    range,
                    error: "Las faltas deben ser un número entero mayor o igual a 0",
                });
        });
    }

    const main: XlsxSheet = {
        name: MAIN_SHEET,
        rows,
        widths: [5, 14, 36, ...columns.map((column) => (isTextColumn(column.attribute) ? 30 : 14))],
        merges,
        frozen: { rows: firstDataRow, cols: FIXED_COLUMNS },
        validations,
        protect: true,
    };

    const info: XlsxSheet = {
        name: INFO_SHEET,
        hidden: "very",
        rows: [
            ["format", FORMAT],
            ["version", VERSION],
            ["school_id", String(input.schoolId)],
            ["course_id", input.sheetCourseId],
            ["current_course_id", current.course.course_id],
            ["term_id", input.termId],
            ["generated_at", new Date().toISOString()],
            ["first_data_row", String(firstDataRow + 1)],
            ["person_column", columnName(PERSON_COLUMN)],
            [],
            ["column", "course_id", "attribute", "editable"],
            ...columns.map((column, index) => [
                columnName(FIXED_COLUMNS + index),
                column.node.course.course_id,
                column.attribute,
                column.editable ? "1" : "0",
            ]),
        ].map((row) => row.map<XlsxCell>((value) => ({ value }))),
    };

    return writeXlsx([main, info]);
};

// ---------------------------------------------------------------- reading

export class GradeFileError extends Error {}

export interface GradeFileCell {
    courseId: string;
    personId: string;
    attribute: GradeAttributeKey;
    value: string;
}

export interface ParsedGradeFile {
    schoolId: string;
    courseId: string;
    currentCourseId: string;
    termId: string;
    cells: GradeFileCell[];
    unknownRows: number; // rows with a value but no student ID
}

// Spreadsheets store 8.3 as 8.300000000000001 now and then.
const normalize = (raw: string, attribute: GradeAttributeKey) => {
    const value = raw.trim();
    if (isNumericField(attribute) && isNumeric(value)) return String(Number(Number(value).toPrecision(12)));
    return value;
};

export const parseGradeFile = async (buffer: ArrayBuffer): Promise<ParsedGradeFile> => {
    let sheets;
    try {
        sheets = await readXlsx(buffer);
    } catch {
        throw new GradeFileError("El archivo no es un libro de Excel (.xlsx) válido.");
    }
    const info = sheets.get(INFO_SHEET);
    const values = new Map((info ?? []).map((row) => [row[0] ?? "", row[1] ?? ""]));
    if (!info || values.get("format") !== FORMAT)
        throw new GradeFileError(
            "El archivo no fue generado desde la captura de calificaciones. Descarga la plantilla con «Exportar a Excel».",
        );
    if (values.get("version") !== VERSION)
        throw new GradeFileError("El archivo es de una versión anterior de la captura. Vuelve a exportarlo.");
    const main = sheets.get(MAIN_SHEET);
    if (!main) throw new GradeFileError(`El archivo no tiene la hoja «${MAIN_SHEET}».`);

    const header = info.findIndex((row) => row[0] === "column" && row[1] === "course_id");
    const columns = info
        .slice(header + 1)
        .filter((row) => row[0] && row[1] && ATTRIBUTE_KEYS.includes(row[2] as GradeAttributeKey))
        .map((row) => ({
            index: columnIndex(row[0].trim().toUpperCase()),
            courseId: row[1],
            attribute: row[2] as GradeAttributeKey,
        }));
    if (header < 0 || columns.length === 0) throw new GradeFileError("El archivo no tiene columnas de calificaciones.");

    const firstDataRow = Number(values.get("first_data_row")) - 1;
    const personColumn = columnIndex(values.get("person_column") || columnName(PERSON_COLUMN));
    if (!(firstDataRow > 0)) throw new GradeFileError("El archivo está incompleto.");

    // Each column keeps its key: the course and field are checked against the row of keys.
    const keyRow = main[firstDataRow - 2] ?? [];
    const fieldRow = main[firstDataRow - 1] ?? [];
    const moved = columns.find(
        ({ index, courseId, attribute }) =>
            (keyRow[index] ?? "").trim() !== courseId || !(fieldRow[index] ?? "").startsWith(fieldLabel(attribute)),
    );
    if (moved)
        throw new GradeFileError(
            "Las columnas del archivo no coinciden con las que se exportaron (se movieron, insertaron o borraron columnas). Vuelve a exportarlo.",
        );

    const cells: GradeFileCell[] = [];
    let unknownRows = 0;
    main.slice(firstDataRow).forEach((row) => {
        const personId = (row[personColumn] ?? "").trim();
        const hasValues = columns.some(({ index }) => (row[index] ?? "").trim() !== "");
        if (!personId) {
            if (hasValues) unknownRows++;
            return;
        }
        columns.forEach(({ index, courseId, attribute }) =>
            cells.push({ courseId, personId, attribute, value: normalize(row[index] ?? "", attribute) }),
        );
    });

    return {
        schoolId: values.get("school_id") ?? "",
        courseId: values.get("course_id") ?? "",
        currentCourseId: values.get("current_course_id") ?? "",
        termId: values.get("term_id") ?? "",
        cells,
        unknownRows,
    };
};
