"use client";

import { ChangeEvent, ClipboardEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";

import { ConfirmModal } from "../../components/ConfirmModal";
import { ErrorAlert } from "../../components/FormFields";
import { formatDate } from "../../grade-configs/constants";
import { ChildCourseModal } from "../../groups/components/ChildCourseModal";
import { subjectTypeLabel } from "../../subjects/constants";
import { DEFAULT_COLUMNS, GRADE_COLUMNS, isTextColumn } from "../constants";
import { GradeCapture as Capture, ImportResult } from "../hooks/useGradeCapture";
import {
    SUB_COURSE_TYPES,
    canAddSubCourses,
    canDeleteSubCourse,
    describeSubCourse,
    subCourseTypesLabel,
    useSubCourses,
} from "../hooks/useSubCourses";
import { buildColumns, coursesBelow, isLeaf } from "../lib/columns";
import { GradeFileError, buildGradeFile, gradeFileName, parseGradeFile } from "../lib/gradeFile";
import { CONFIG_SCOPE_LABELS, ConfigSource, findSpecial, letterOf, markLegend, shownMark } from "../lib/gradeFormat";
import { SheetNode, checkCell, descendants, formatValue, isFailing, isRecord } from "../lib/sheet";
import { CourseTreePanel } from "./CourseTreePanel";
import { FieldPicker } from "./FieldPicker";

interface GradeCaptureProps {
    capture: Capture;
    termLabel: string;
    // Set when nothing can be changed (e.g. a teacher in a closed term). A
    // term calculated from its sub-terms is always read-only.
    readOnlyReason?: string | null;
    // Shown (without locking) e.g. to an admin in a closed term.
    notice?: string | null;
}

const TREE_KEY = "academic.gradeCapture.showTree";
const FIELDS_KEY = "academic.gradeCapture.fields";

const FIELD_KEYS = GRADE_COLUMNS.map(({ key }) => key);

const inputWidth = (attribute: GradeAttributeKey) => (isTextColumn(attribute) ? "w-40" : "w-16");

// Long course names are cut to their first characters (the full name shows on hover).
const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
// What fits over a course's fields in the table: about 9 characters per field.
const headerChars = (fieldCount: number) => Math.max(14, fieldCount * 9);

// Capture of a course and its tree: the tree on the side and, for the
// current course, one row per student with its fields and, when the courses
// right below it are leaves (sub-courses or records with nothing below), the
// fields of each of them. Courses below that have their own sub-courses are
// captured by navigating to them.
export function GradeCapture({ capture, termLabel, readOnlyReason: lockedReason, notice }: GradeCaptureProps) {
    const {
        tree,
        students,
        current,
        path,
        navigate,
        formatOf,
        isExcluded,
        modeOf,
        ignoredBy,
        valueOf,
        isChanged,
        setValue,
        dirtyCount,
        errorCount,
        discardChanges,
        applyFile,
        handleSave,
        captureDirectly,
        restoreCalculation,
        loading,
        saving,
        error,
        saveError,
        savedMessage,
        formulaWarnings,
        recalculating,
        recalcFailures,
        dismissRecalcFailures,
        dismissFormulaWarnings,
    } = capture;
    // Fields shown for every course of the row (remembered in this browser).
    const [fields, setFields] = useState<GradeAttributeKey[]>(DEFAULT_COLUMNS);
    useEffect(() => {
        try {
            const stored = JSON.parse(localStorage.getItem(FIELDS_KEY) ?? "null");
            if (Array.isArray(stored)) {
                const valid = FIELD_KEYS.filter((key) => stored.includes(key));
                if (valid.length > 0) setFields(valid);
            }
        } catch {
            // storage unavailable or invalid: keep the defaults
        }
    }, []);
    const changeFields = (next: GradeAttributeKey[]) => {
        setFields(next);
        try {
            localStorage.setItem(FIELDS_KEY, JSON.stringify(next));
        } catch {
            // storage unavailable
        }
    };
    // The tree takes room from the grid: hidden unless asked for (remembered).
    const [showTree, setShowTree] = useState(false);
    // The summary of the grade config of the marks on screen, on demand.
    const [showFormat, setShowFormat] = useState(false);
    useEffect(() => {
        try {
            setShowTree(localStorage.getItem(TREE_KEY) === "1");
        } catch {
            // storage unavailable: keep it hidden
        }
    }, []);
    const toggleTree = () =>
        setShowTree((prev) => {
            try {
                localStorage.setItem(TREE_KEY, prev ? "0" : "1");
            } catch {
                // storage unavailable
            }
            return !prev;
        });
    const [confirmDirect, setConfirmDirect] = useState(false);
    const [confirmRestore, setConfirmRestore] = useState(false);
    const [directLoading, setDirectLoading] = useState(false);
    const [directError, setDirectError] = useState<string | null>(null);

    const readOnlyReason = capture.sheet?.term_calculated
        ? `El periodo ${termLabel} se calcula de sus sub-periodos: sus calificaciones se actualizan al capturar en ellos. Solo puedes consultar.`
        : lockedReason;
    const readOnly = !!readOnlyReason;
    const ignoredAncestor = current ? ignoredBy(current) : null;
    const mode = current ? modeOf(current) : "direct";
    const hasBelow = !!current && (current.children.length > 0 || current.records.length > 0);

    // Below the current course: leaves go in the row; the rest are navigated to.
    const below = useMemo(() => (current ? coursesBelow(current) : []), [current]);
    const studentNames = useMemo(
        () => new Map(students.map((student) => [student.person_id, student.person_name])),
        [students],
    );
    const branches = useMemo(() => below.filter((node) => !isLeaf(node)), [below]);

    const { groups, columns } = useMemo(
        () =>
            current
                ? buildColumns(current, fields, modeOf, (node) => readOnly || !!ignoredBy(node))
                : { groups: [], columns: [] },
        [current, fields, readOnly, ignoredBy, modeOf],
    );

    // How the marks on screen are captured: the current course's and, when
    // they differ, its columns' (e.g. records graded with letters), by type.
    const legends = useMemo(() => {
        if (!current) return [];
        const nodes = [current, ...columns.filter((c) => c.attribute === "mark").map((c) => c.node)];
        const byLegend = new Map<string, { types: Set<string>; sources: Map<string, ConfigSource> }>();
        new Map(nodes.map((node) => [node.course.course_id, node])).forEach((node) => {
            const format = formatOf(node.course.course_id);
            const legend = markLegend(format);
            if (!legend) return;
            const type = isRecord(node.course, node.relation) ? "REGISTRO" : (node.course.subject_type ?? "");
            const entry = byLegend.get(legend) ?? { types: new Set<string>(), sources: new Map() };
            entry.types.add(subjectTypeLabel(type) || type);
            if (format.config) entry.sources.set(format.config.id, format.config);
            byLegend.set(legend, entry);
        });
        return [...byLegend.entries()].map(([legend, { types, sources }]) => ({
            legend,
            types: [...types].join(", "),
            sources: [...sources.values()],
        }));
    }, [current, columns, formatOf]);

    // Types on screen without grade config in this term (none of the stage,
    // or none in force when the term opened).
    const unconfigured = useMemo(() => {
        if (!current) return [];
        const nodes = [current, ...columns.filter((c) => c.attribute === "mark").map((c) => c.node)];
        const types = new Set<string>();
        nodes.forEach((node) => {
            if (formatOf(node.course.course_id).configured) return;
            const type = isRecord(node.course, node.relation) ? "REGISTRO" : (node.course.subject_type ?? "");
            types.add(subjectTypeLabel(type) || type);
        });
        return [...types];
    }, [current, columns, formatOf]);

    // Sub-courses of the capture's types, added and deleted from here.
    const subCourses = useSubCourses(capture);

    // Excel: the row on screen out, and back in as unsaved changes.
    const fileInput = useRef<HTMLInputElement>(null);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState<ImportResult | null>(null);
    const [importError, setImportError] = useState<string | null>(null);
    useEffect(() => {
        setImportResult(null);
        setImportError(null);
    }, [capture.sheet]);

    const exportFile = () => {
        if (!current || !capture.sheet) return;
        const blob = buildGradeFile({
            schoolId: getOrgConfig().schoolId ?? "",
            sheetCourseId: capture.sheet.course_id,
            termId: capture.sheet.term_id,
            termLabel,
            current,
            groups,
            columns,
            students,
            valueOf,
            formatOf,
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = gradeFileName({ current, termLabel });
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const importFile = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // the same file can be chosen again
        if (!file) return;
        try {
            setImporting(true);
            setImportError(null);
            setImportResult(null);
            setImportResult(applyFile(await parseGradeFile(await file.arrayBuffer())));
        } catch (err) {
            setImportError(err instanceof GradeFileError ? err.message : "No se pudo leer el archivo");
        } finally {
            setImporting(false);
        }
    };

    if (loading && !tree) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando calificaciones..." />
            </div>
        );
    }
    if (error) return <ErrorAlert message={error} />;
    if (!tree || !current) return null;

    // Enter / arrows move between cells; the grid is addressed by indexes.
    const focusCell = (row: number, col: number) => {
        const input = document.querySelector<HTMLInputElement>(`input[data-grid-row="${row}"][data-grid-col="${col}"]`);
        input?.focus();
        input?.select();
    };
    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, row: number, col: number) => {
        const moves: Record<string, [number, number]> = {
            Enter: [1, 0],
            ArrowDown: [1, 0],
            ArrowUp: [-1, 0],
        };
        const move = moves[e.key];
        if (!move) return;
        e.preventDefault();
        focusCell(row + move[0], col + move[1]);
    };

    // A block copied from a spreadsheet fills down and to the right.
    const onPaste = (e: ClipboardEvent<HTMLInputElement>, row: number, col: number) => {
        const text = e.clipboardData.getData("text");
        if (!text.includes("\t") && !text.includes("\n")) return;
        e.preventDefault();
        text.replace(/\r/g, "")
            .replace(/\n$/, "")
            .split("\n")
            .forEach((line, i) =>
                line.split("\t").forEach((value, j) => {
                    const student = students[row + i];
                    const column = columns[col + j];
                    if (student && column?.editable)
                        setValue(column.node.course.course_id, student.person_id, column.attribute, value.trim());
                }),
            );
    };

    // Switches between direct capture and calculation from the sub-courses.
    const runSwitch = async (action: (node: SheetNode) => Promise<void>, close: () => void) => {
        try {
            setDirectLoading(true);
            setDirectError(null);
            await action(current);
            close();
        } catch (err) {
            setDirectError(getApiErrorMessage(err, "No se pudieron eliminar las calificaciones"));
        } finally {
            setDirectLoading(false);
        }
    };
    const closeDirect = () => {
        setConfirmDirect(false);
        setDirectError(null);
    };
    const closeRestore = () => {
        setConfirmRestore(false);
        setDirectError(null);
    };

    const teachers = current.course.teachers ?? [];
    // Taken by blocks: each student's grades come from the block they take.
    const byBlocks = !!current.course.divisible;
    const blockOf = new Map(
        byBlocks
            ? (capture.sheet?.blocks ?? [])
                  .filter((row) => row.course_id === current.course.course_id)
                  .map((row) => [row.person_id, row.block])
            : [],
    );
    // A course with nothing below it: no tree to show.
    const singleCourse = tree.root.children.length === 0 && tree.root.records.length === 0;
    // With only the current course in the row, its name over the fields is redundant.
    const oneGroup = groups.length === 1;
    const fieldHeaders = columns.map((column) => (
        <th
            key={column.key}
            className={`text-center text-xs font-normal ${column.first && !oneGroup ? "border-base-300 border-l" : ""}`}
            title={column.title}>
            <span className="inline-flex items-center gap-1">
                {column.label}
                {!column.editable && !readOnly && (
                    <span className="iconify lucide--sigma size-3" title="Calculado"></span>
                )}
            </span>
        </th>
    ));
    const subCount = descendants(current).length;
    // Adds sub-courses to the current course: in the table's toolbar.
    const addSubButton = !readOnly && !ignoredAncestor && canAddSubCourses(current) && (
        <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => subCourses.openAdd(current)}
            disabled={dirtyCount > 0 || subCourses.opening}
            title={
                dirtyCount > 0
                    ? "Guarda o descarta los cambios primero"
                    : `Agregar sub-cursos de tipo ${subCourseTypesLabel} a ${current.course.name}`
            }>
            {subCourses.opening ? (
                <span className="loading loading-spinner loading-xs"></span>
            ) : (
                <span className="iconify lucide--plus size-4"></span>
            )}
            Sub-cursos
        </button>
    );
    // The sub-course whose deletion is being confirmed, described for the message.
    const removal = (() => {
        const node = subCourses.deleteTarget;
        if (!node) return null;
        const parent = node.parentId ? (tree.byId.get(node.parentId) ?? null) : null;
        const below = descendants(node);
        const records = below.filter((child) => isRecord(child.course, child.relation)).length;
        return {
            info: describeSubCourse(node),
            parent,
            below: { records, courses: below.length - records },
            siblings: parent ? parent.children.length + parent.records.length - 1 : 0,
        };
    })();

    return (
        <div>
            <section className="min-w-0">
                {/* Messages first */}
                {readOnlyReason && (
                    <div className="alert alert-info mb-3">
                        <span className="iconify lucide--lock size-5"></span>
                        <div>{readOnlyReason}</div>
                    </div>
                )}
                {capture.sheet?.filter && (
                    <div className="alert alert-info mb-3 items-start">
                        <span className="iconify lucide--filter mt-0.5 size-5"></span>
                        <div className="text-sm">
                            <div>
                                Periodo filtrado: se muestran {capture.sheet.filter.shown} de{" "}
                                {capture.sheet.filter.total} alumnos
                                {capture.sheet.filter.condition
                                    ? `, los que cumplen: ${capture.sheet.filter.condition}`
                                    : ""}
                                .
                            </div>
                            {capture.sheet.filter.hidden_with_grades > 0 && (
                                <div>
                                    {capture.sheet.filter.hidden_with_grades} alumno(s) que ya no cumplen la condición
                                    tienen calificaciones en este periodo (se conservan, no se muestran).
                                </div>
                            )}
                            {capture.sheet.filter.errors.length > 0 && (
                                <div>
                                    No se pudo evaluar la condición de{" "}
                                    {capture.sheet.filter.errors
                                        .map((error) => `${error.person_name || error.person_id} (${error.message})`)
                                        .join(", ")}
                                    ; se muestran.
                                </div>
                            )}
                        </div>
                    </div>
                )}
                {notice && !readOnlyReason && (
                    <div className="alert alert-warning mb-3">
                        <span className="iconify lucide--alert-triangle size-5"></span>
                        <div>{notice}</div>
                    </div>
                )}
                {ignoredAncestor && (
                    <div className="alert alert-warning mb-3">
                        <span className="iconify lucide--ban size-5"></span>
                        <div>
                            {ignoredAncestor.course.name} se captura directamente, así que este curso no se califica.
                        </div>
                    </div>
                )}
                <ErrorAlert message={saveError} />
                {savedMessage && (
                    <div className="alert alert-success mb-3">
                        <span className="iconify lucide--check-circle size-5"></span>
                        <div>{savedMessage}</div>
                    </div>
                )}
                {recalculating && (
                    <div className="alert alert-info mb-3">
                        <span className="loading loading-spinner loading-sm"></span>
                        <div>
                            Actualizando los periodos calculados (resultados, finales) y fórmulas que dependen de estas
                            calificaciones…
                        </div>
                    </div>
                )}
                {recalcFailures.length > 0 && (
                    <div className="alert alert-error mb-3 items-start">
                        <span className="iconify lucide--circle-x size-5"></span>
                        <div className="flex-1">
                            <div className="font-medium">
                                {recalcFailures.length === 1
                                    ? "No se pudieron calcular los periodos calculados de una calificación"
                                    : `No se pudieron calcular los periodos calculados de ${recalcFailures.length} calificaciones`}
                                ; vuelve a guardarlas o recalcula el curso:
                            </div>
                            <ul className="mt-1 list-disc pl-5 text-sm">
                                {recalcFailures.map((failure) => (
                                    <li key={`${failure.course_id}|${failure.term_id}|${failure.person_id}`}>
                                        {studentNames.get(failure.person_id) ?? failure.person_id} ·{" "}
                                        {tree?.byId.get(failure.course_id)?.course.name ?? failure.course_id} · periodo{" "}
                                        {failure.term_id}: {failure.message}
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <button
                            type="button"
                            className="btn btn-ghost btn-xs btn-square"
                            aria-label="Cerrar"
                            onClick={dismissRecalcFailures}>
                            <span className="iconify lucide--x size-4"></span>
                        </button>
                    </div>
                )}
                {formulaWarnings.length > 0 && (
                    <div className="alert alert-warning mb-3 items-start">
                        <span className="iconify lucide--alert-triangle size-5"></span>
                        <div className="flex-1">
                            <div className="font-medium">
                                {formulaWarnings.length === 1
                                    ? "Una calificación calculada con fórmula no se pudo calcular"
                                    : `${formulaWarnings.length} calificaciones calculadas con fórmula no se pudieron calcular`}
                                ; quedaron sin calificación hasta que se corrija la fórmula o su configuración:
                            </div>
                            <ul className="mt-1 list-disc pl-5 text-sm">
                                {formulaWarnings.map((warning) => (
                                    <li key={`${warning.course_id}|${warning.term_id}|${warning.person_id}`}>
                                        {studentNames.get(warning.person_id) ?? warning.person_id} ·{" "}
                                        {warning.course_name || warning.subject_id || warning.course_id}
                                        {warning.group_id ? ` (${warning.group_id})` : ""} · periodo{" "}
                                        {warning.term_description || warning.term_id}: {warning.message}
                                        {warning.cleared ? " Se borró la calificación que tenía." : ""}
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <button
                            type="button"
                            className="btn btn-ghost btn-xs btn-square"
                            aria-label="Cerrar"
                            onClick={dismissFormulaWarnings}>
                            <span className="iconify lucide--x size-4"></span>
                        </button>
                    </div>
                )}
                <ErrorAlert message={importError} />
                <ErrorAlert message={subCourses.error} />
                {importResult && (
                    <div className={`alert mb-3 ${importResult.changes > 0 ? "alert-info" : "alert-warning"}`}>
                        <span className="iconify lucide--file-check size-5"></span>
                        <div className="flex-1">
                            {importResult.changes > 0
                                ? `Se cargaron cambios de ${importResult.changes} ${
                                      importResult.changes === 1 ? "calificación" : "calificaciones"
                                  }. Revísalos y guarda para aplicarlos.`
                                : "El archivo no tiene cambios respecto a lo que se muestra."}
                            {importResult.unknownStudents > 0 &&
                                ` ${importResult.unknownStudents} ${
                                    importResult.unknownStudents === 1
                                        ? "renglón no corresponde"
                                        : "renglones no corresponden"
                                } a alumnos del curso y se ${importResult.unknownStudents === 1 ? "ignoró" : "ignoraron"}.`}
                            {importResult.ignoredCells > 0 &&
                                ` ${importResult.ignoredCells} ${
                                    importResult.ignoredCells === 1
                                        ? "celda calculada o bloqueada cambió"
                                        : "celdas calculadas o bloqueadas cambiaron"
                                } y no se ${importResult.ignoredCells === 1 ? "cargó" : "cargaron"}.`}
                        </div>
                        <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => setImportResult(null)}
                            aria-label="Cerrar">
                            <span className="iconify lucide--x size-4"></span>
                        </button>
                    </div>
                )}

                {/* Course name, with deleting the sub-course on the right */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                        {current.course.name}
                        {byBlocks && (
                            <span
                                className="badge badge-sm badge-soft badge-info gap-1 font-normal"
                                title="Las calificaciones de esta materia vienen del bloque que toma cada alumno: se capturan en el bloque y se copian aquí.">
                                <span className="iconify lucide--blocks size-3.5"></span>
                                Por bloques
                            </span>
                        )}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                        {!readOnly && canDeleteSubCourse(current) && (
                            <button
                                type="button"
                                className="btn btn-ghost btn-sm btn-square text-error"
                                onClick={() => subCourses.requestDelete(current)}
                                disabled={dirtyCount > 0}
                                title={
                                    dirtyCount > 0
                                        ? "Guarda o descarta los cambios primero"
                                        : `Eliminar ${describeSubCourse(current).phrase} ${describeSubCourse(current).name}`
                                }
                                aria-label={`Eliminar ${current.course.name}`}>
                                <span className="iconify lucide--trash-2 size-4"></span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Course data */}
                <div className="mb-3">
                    <div className="text-base-content/70 flex flex-wrap items-center gap-x-1 text-sm">
                        <span>
                            Grupo {current.course.group_id} · Periodo {termLabel}
                            {teachers.length > 0 && <> · {teachers.map((t) => t.name).join(", ")}</>}
                        </span>
                        {legends.length > 0 && (
                            <button
                                type="button"
                                className="btn btn-ghost btn-xs gap-1 font-normal"
                                onClick={() => setShowFormat((shown) => !shown)}
                                aria-expanded={showFormat}
                                title={showFormat ? "Ocultar cómo se califica" : "Ver cómo se califica"}>
                                <span className="iconify lucide--sliders-horizontal size-3.5"></span>
                                Cómo se califica
                                <span
                                    className={`iconify size-3.5 ${showFormat ? "lucide--chevron-up" : "lucide--chevron-down"}`}></span>
                            </button>
                        )}
                    </div>
                    {showFormat && legends.length > 0 && (
                        <div className="bg-base-200/60 rounded-box text-base-content/80 mt-1 space-y-0.5 px-3 py-2 text-sm">
                            {legends.map(({ legend, types, sources }) => (
                                <div key={legend}>
                                    <p>
                                        {legends.length > 1 && <span className="font-medium">{types}: </span>}
                                        {legend}
                                    </p>
                                    {sources.map((source) => (
                                        <p
                                            key={source.id}
                                            className="text-base-content/60 flex flex-wrap items-center gap-1.5 text-xs">
                                            <span>Configuración:</span>
                                            <span
                                                className={`badge badge-xs badge-soft ${source.scope === "GENERAL" ? "badge-ghost" : "badge-primary"}`}>
                                                {CONFIG_SCOPE_LABELS[source.scope]}
                                            </span>
                                            <span className="font-mono">{source.id}</span>
                                            {source.effectiveDate && (
                                                <span>desde {formatDate(source.effectiveDate)}</span>
                                            )}
                                        </p>
                                    ))}
                                </div>
                            ))}
                        </div>
                    )}
                    {unconfigured.length > 0 && (
                        <p className="text-warning mt-1 flex items-start gap-1.5 text-sm">
                            <span className="iconify lucide--alert-triangle mt-0.5 size-4 shrink-0"></span>
                            <span>
                                Sin configuración de calificaciones en el periodo {termLabel}
                                {legends.length > 1 || unconfigured.length > 1 ? ` (${unconfigured.join(", ")})` : ""}:
                                se usa la escala del plan de estudios y se aceptan decimales sin límite. Revisa que el
                                nivel tenga una configuración con fecha efectiva igual o anterior a la apertura del
                                periodo.
                            </span>
                        </p>
                    )}
                </div>

                {/* How the course is graded, then the tree: where the course is,
                    and the whole tree on demand (not for a course alone) */}
                {!singleCourse && (
                    <div className="mb-3">
                        {/* How the course is graded on the left, the switch to the other way on the right */}
                        {hasBelow && (
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <span
                                    className={`badge badge-soft ${mode === "direct" ? "badge-info" : "badge-ghost"}`}>
                                    {mode === "direct"
                                        ? "Captura directa (sus sub-cursos se ignoran)"
                                        : current.children.length > 0
                                          ? "Se calcula de sus sub-cursos"
                                          : "Se calcula de sus registros"}
                                </span>
                                {hasBelow && mode === "calculated" && !readOnly && !ignoredAncestor && (
                                    <button
                                        type="button"
                                        className="btn btn-outline btn-warning btn-xs"
                                        onClick={() => setConfirmDirect(true)}
                                        disabled={dirtyCount > 0}
                                        title={
                                            dirtyCount > 0
                                                ? "Guarda o descarta los cambios primero"
                                                : "Ignorar los sub-cursos y capturar este curso"
                                        }>
                                        <span className="iconify lucide--pencil-line size-3.5"></span>
                                        Capturar directo
                                    </button>
                                )}
                                {hasBelow && mode === "direct" && !readOnly && !ignoredAncestor && (
                                    <button
                                        type="button"
                                        className="btn btn-outline btn-xs"
                                        onClick={() => setConfirmRestore(true)}
                                        disabled={dirtyCount > 0}
                                        title={
                                            dirtyCount > 0
                                                ? "Guarda o descarta los cambios primero"
                                                : "Volver a calcular este curso de sus sub-cursos"
                                        }>
                                        <span className="iconify lucide--sigma size-3.5"></span>
                                        Calcular por sub-cursos
                                    </button>
                                )}
                            </div>
                        )}
                        <div className="border-base-300 rounded-lg border">
                            <div className="flex items-center gap-2 px-2 py-1">
                                <button
                                    type="button"
                                    className={`btn btn-sm ${showTree ? "btn-active" : "btn-ghost"}`}
                                    onClick={toggleTree}
                                    aria-expanded={showTree}
                                    title={showTree ? "Ocultar el árbol de cursos" : "Mostrar el árbol de cursos"}>
                                    <span className="iconify lucide--list-tree size-4"></span>
                                    Árbol
                                    <span
                                        className={`iconify size-4 ${showTree ? "lucide--chevron-up" : "lucide--chevron-down"}`}></span>
                                </button>
                                <div className="breadcrumbs min-w-0 py-0 text-sm">
                                    <ul>
                                        {path.map((node) => (
                                            <li key={node.course.course_id}>
                                                {node === current ? (
                                                    <span className="font-medium" title={node.course.name}>
                                                        {shorten(node.course.name, 32)}
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="link link-hover"
                                                        onClick={() => navigate(node.course.course_id)}
                                                        title={node.course.name}>
                                                        {shorten(node.course.name, 24)}
                                                    </button>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                            {showTree && (
                                <div className="border-base-300 max-h-72 overflow-y-auto border-t p-2">
                                    <CourseTreePanel capture={capture} />
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Sub-courses to open */}
                {branches.length > 0 && modeOf(current) === "calculated" && (
                    <div className="bg-base-200/60 mb-3 rounded-lg p-3">
                        <p className="text-base-content/70 mb-2 text-sm">
                            Este curso se calcula de sus sub-cursos. Para capturar, abre uno:
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {branches.map((node) => (
                                <button
                                    key={node.course.course_id}
                                    type="button"
                                    className="btn btn-sm btn-outline"
                                    onClick={() => navigate(node.course.course_id)}
                                    title={node.course.name}>
                                    {shorten(node.course.name, 32)}
                                    <span className="text-base-content/60 font-mono text-xs">
                                        {capture.progressOf(node)}/{students.length}
                                    </span>
                                    <span className="iconify lucide--chevron-right size-4"></span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {students.length === 0 ? (
                    <>
                        {addSubButton && <div className="mb-1 flex justify-end">{addSubButton}</div>}
                        <p className="text-base-content/60 py-12 text-center">No hay alumnos inscritos en este curso</p>
                    </>
                ) : (
                    // As wide as the table (up to the page), so Excel sits at its top right.
                    <div className="w-max max-w-full">
                        <div className="mb-1 flex items-center justify-end gap-1">
                            <FieldPicker selected={fields} onChange={changeFields} />
                            <span className="bg-base-300 mx-1 h-5 w-px" aria-hidden="true"></span>
                            {addSubButton && (
                                <>
                                    {addSubButton}
                                    <span className="bg-base-300 mx-1 h-5 w-px" aria-hidden="true"></span>
                                </>
                            )}
                            <button
                                type="button"
                                className="btn btn-ghost btn-sm btn-square"
                                onClick={exportFile}
                                title="Exportar a Excel la tabla que se muestra, para capturarla fuera del sistema"
                                aria-label="Exportar a Excel">
                                <span className="iconify lucide--file-down size-5"></span>
                            </button>
                            {!readOnly && (
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm btn-square"
                                    onClick={() => fileInput.current?.click()}
                                    disabled={importing}
                                    title="Importar un archivo exportado de esta captura; los cambios quedan pendientes de guardar"
                                    aria-label="Importar de Excel">
                                    {importing ? (
                                        <span className="loading loading-spinner loading-xs"></span>
                                    ) : (
                                        <span className="iconify lucide--file-up size-5"></span>
                                    )}
                                </button>
                            )}
                            <input
                                ref={fileInput}
                                type="file"
                                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                className="hidden"
                                onChange={importFile}
                            />
                        </div>
                        <div className="max-h-[65vh] overflow-auto">
                            <table className="table-sm table w-max">
                                {/* The whole header sticks (both rows: course names and fields);
                                    pinning each row would stack them at the top. */}
                                <thead className="bg-base-100 sticky top-0 z-20 shadow-[0_1px_0_var(--color-base-300)]">
                                    <tr>
                                        <th rowSpan={oneGroup ? 1 : 2} className="w-10 align-bottom">
                                            #
                                        </th>
                                        <th rowSpan={oneGroup ? 1 : 2} className="align-bottom">
                                            Folio
                                        </th>
                                        <th
                                            rowSpan={oneGroup ? 1 : 2}
                                            className="bg-base-100 sticky left-0 z-30 min-w-56 align-bottom">
                                            Alumno
                                        </th>
                                        {oneGroup
                                            ? fieldHeaders
                                            : groups.map(({ node, label, own }) => (
                                                  <th
                                                      key={node.course.course_id}
                                                      colSpan={columns.filter((column) => column.node === node).length}
                                                      className={`border-base-300 border-l text-center whitespace-nowrap ${own ? "" : "font-medium"}`}
                                                      title={
                                                          label === node.course.name
                                                              ? label
                                                              : `${label} · ${node.course.name}`
                                                      }>
                                                      <span className="inline-flex items-center gap-1">
                                                          <span>
                                                              {shorten(
                                                                  label,
                                                                  headerChars(
                                                                      columns.filter((column) => column.node === node)
                                                                          .length,
                                                                  ),
                                                              )}
                                                          </span>
                                                          {!own && !readOnly && canDeleteSubCourse(node) && (
                                                              <button
                                                                  type="button"
                                                                  className="btn btn-ghost btn-xs btn-square text-base-content/50 hover:text-error"
                                                                  onClick={() => subCourses.requestDelete(node)}
                                                                  disabled={dirtyCount > 0}
                                                                  title={
                                                                      dirtyCount > 0
                                                                          ? "Guarda o descarta los cambios primero"
                                                                          : `Eliminar ${label}`
                                                                  }
                                                                  aria-label={`Eliminar ${label}`}>
                                                                  <span className="iconify lucide--trash-2 size-3.5"></span>
                                                              </button>
                                                          )}
                                                      </span>
                                                  </th>
                                              ))}
                                    </tr>
                                    {!oneGroup && <tr>{fieldHeaders}</tr>}
                                </thead>
                                <tbody>
                                    {students.map((student, rowIndex) => (
                                        <tr key={student.person_id} className="hover:bg-base-200/50">
                                            <td className="text-base-content/60">{rowIndex + 1}</td>
                                            <td className="text-base-content/60 font-mono text-xs whitespace-nowrap">
                                                {student.person_id}
                                            </td>
                                            <td className="bg-base-100 sticky left-0 z-10">
                                                <div className="flex flex-col">
                                                    <span>{student.person_name}</span>
                                                    {byBlocks &&
                                                        (blockOf.get(student.person_id) ? (
                                                            <span
                                                                className="text-info flex items-center gap-1 text-xs"
                                                                title={`Sus calificaciones vienen del bloque ${blockOf.get(student.person_id)!.name} (${blockOf.get(student.person_id)!.group_id})`}>
                                                                <span className="iconify lucide--blocks size-3"></span>
                                                                {blockOf.get(student.person_id)!.name}
                                                            </span>
                                                        ) : (
                                                            <span
                                                                className="text-warning flex items-center gap-1 text-xs"
                                                                title="El alumno no tiene bloque: sus calificaciones no vienen de ningún bloque">
                                                                <span className="iconify lucide--blocks size-3"></span>
                                                                Sin bloque
                                                            </span>
                                                        ))}
                                                </div>
                                            </td>
                                            {columns.map((column, colIndex) => {
                                                const courseId = column.node.course.course_id;
                                                const value = valueOf(courseId, student.person_id, column.attribute);
                                                const format = formatOf(courseId);
                                                const isMark = column.attribute === "mark";
                                                const issue = checkCell(column.attribute, value, format);
                                                const failing = !issue && isFailing(column.attribute, value, format);
                                                const special = isMark ? findSpecial(format, value) : null;
                                                const changed = isChanged(
                                                    courseId,
                                                    student.person_id,
                                                    column.attribute,
                                                );
                                                const border =
                                                    column.first && !oneGroup ? "border-base-300 border-l" : "";
                                                if (!column.editable) {
                                                    const excluded = isMark && isExcluded(courseId, student.person_id);
                                                    return (
                                                        <td
                                                            key={column.key}
                                                            className={`text-base-content/60 text-center ${border} ${failing ? "text-error" : ""}`}
                                                            title={
                                                                excluded
                                                                    ? "No cuenta: sus sub-cursos no cuentan (exentos)"
                                                                    : (special?.label ?? undefined)
                                                            }>
                                                            {excluded ? (
                                                                <span className="italic">no cuenta</span>
                                                            ) : isMark && !special && value ? (
                                                                shownMark(format, formatValue(value))
                                                            ) : (
                                                                formatValue(value) || "—"
                                                            )}
                                                        </td>
                                                    );
                                                }
                                                // A number shown as a letter: the letter next to it.
                                                const letter =
                                                    isMark && format.capture === "NUMERIC"
                                                        ? letterOf(format, value)
                                                        : null;
                                                return (
                                                    <td
                                                        key={column.key}
                                                        className={`text-center whitespace-nowrap ${border}`}>
                                                        <input
                                                            type="text"
                                                            inputMode={
                                                                column.attribute === "absence" ||
                                                                (isMark &&
                                                                    format.capture === "NUMERIC" &&
                                                                    format.decimals === 0 &&
                                                                    format.specials.length === 0)
                                                                    ? "numeric"
                                                                    : isMark && format.capture === "NUMERIC"
                                                                      ? "decimal"
                                                                      : "text"
                                                            }
                                                            className={`input input-sm text-center ${inputWidth(column.attribute)} ${
                                                                issue?.level === "error" || failing
                                                                    ? "input-error"
                                                                    : issue
                                                                      ? "input-warning"
                                                                      : ""
                                                            } ${failing ? "text-error font-semibold" : ""} ${changed ? "bg-warning/10" : ""}`}
                                                            value={value}
                                                            onChange={(e) =>
                                                                setValue(
                                                                    courseId,
                                                                    student.person_id,
                                                                    column.attribute,
                                                                    e.target.value,
                                                                )
                                                            }
                                                            onKeyDown={(e) => onKeyDown(e, rowIndex, colIndex)}
                                                            onPaste={(e) => onPaste(e, rowIndex, colIndex)}
                                                            onFocus={(e) => e.target.select()}
                                                            data-grid-row={rowIndex}
                                                            data-grid-col={colIndex}
                                                            title={issue?.message ?? special?.label ?? column.title}
                                                            aria-label={`${column.title} de ${student.person_name}`}
                                                        />
                                                        {letter && !issue && (
                                                            <span className="text-base-content/60 ml-1 text-xs">
                                                                {letter}
                                                            </span>
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {!readOnly && students.length > 0 && (
                    <>
                        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                            {dirtyCount > 0 && (
                                <span className="text-sm">
                                    {dirtyCount} {dirtyCount === 1 ? "calificación" : "calificaciones"} con cambios
                                    {errorCount > 0 && <span className="text-error"> · {errorCount} con error</span>}
                                </span>
                            )}
                            <button
                                className="btn btn-ghost"
                                onClick={discardChanges}
                                disabled={dirtyCount === 0 || saving}>
                                Descartar
                            </button>
                            <button
                                className="btn btn-primary"
                                onClick={handleSave}
                                disabled={dirtyCount === 0 || saving}>
                                {saving ? (
                                    <span className="loading loading-spinner loading-sm"></span>
                                ) : (
                                    "Guardar calificaciones"
                                )}
                            </button>
                        </div>
                        <p className="text-base-content/50 mt-2 text-xs">
                            Enter o ↑ ↓ cambian de alumno y Tab de columna; puedes pegar un bloque copiado de una hoja
                            de cálculo. Los sub-cursos y registros sin nada debajo se capturan en el mismo renglón; los
                            que tienen sus propios sub-cursos se abren desde el árbol. Los cambios se conservan al
                            moverte y se guardan juntos; al guardar se recalculan los cursos superiores. Σ indica un
                            valor calculado. Dejar vacíos todos los campos de un alumno borra su calificación. «Exportar
                            a Excel» descarga esta misma tabla para capturarla fuera del sistema; al importarla, sus
                            cambios se cargan aquí sin guardarse.
                        </p>
                    </>
                )}
            </section>

            <ConfirmModal
                isOpen={confirmDirect}
                title="Capturar directo"
                message={
                    <>
                        <p>
                            <strong>{current.course.name}</strong> dejará de calcularse de sus sub-cursos y se capturará
                            directamente en el periodo {termLabel}.
                        </p>
                        <p className="mt-2">
                            Se eliminarán las calificaciones de este periodo de sus {subCount}{" "}
                            {subCount === 1 ? "sub-curso" : "sub-cursos y registros"}, para todos los alumnos. Después
                            se puede volver a calcular por sub-cursos, pero las calificaciones eliminadas no se
                            recuperan.
                        </p>
                        {directError && <p className="text-error mt-2">{directError}</p>}
                    </>
                }
                confirmLabel="Eliminar y capturar directo"
                loading={directLoading}
                onClose={closeDirect}
                onConfirm={() => runSwitch(captureDirectly, closeDirect)}
            />

            <ConfirmModal
                isOpen={confirmRestore}
                title="Calcular por sub-cursos"
                message={
                    <>
                        <p>
                            <strong>{current.course.name}</strong> dejará de capturarse directamente y volverá a
                            calcularse de sus sub-cursos en el periodo {termLabel}.
                        </p>
                        <p className="mt-2">
                            Se eliminarán las calificaciones capturadas directamente en este curso en el periodo, para
                            todos los alumnos; no se recuperan. Su calificación se calculará al capturar sus sub-cursos.
                        </p>
                        {directError && <p className="text-error mt-2">{directError}</p>}
                    </>
                }
                confirmLabel="Eliminar y calcular por sub-cursos"
                loading={directLoading}
                onClose={closeRestore}
                onConfirm={() => runSwitch(restoreCalculation, closeRestore)}
            />

            <ChildCourseModal
                target={subCourses.target}
                subjects={subCourses.catalog.subjects}
                plan={subCourses.plan}
                stageKey={subCourses.target?.parent.academic_stage_id}
                onSubjectCreated={subCourses.catalog.addSubject}
                existingCourseIds={subCourses.existingCourseIds}
                catalogLoading={subCourses.catalog.loading}
                onClose={subCourses.closeAdd}
                onSaved={subCourses.afterAdd}
                allowedTypes={SUB_COURSE_TYPES}
            />

            <ConfirmModal
                isOpen={!!removal}
                title={removal ? `Eliminar ${removal.info.one}` : ""}
                message={
                    removal && (
                        <>
                            <p>
                                ¿Eliminar {removal.info.phrase} <strong>{removal.info.name}</strong>
                                {removal.parent && (
                                    <>
                                        {" "}
                                        de <strong>{removal.parent.course.name}</strong>
                                    </>
                                )}
                                ?
                            </p>
                            <p className="mt-2">
                                {removal.below.records > 0 &&
                                    `También se eliminan sus ${removal.below.records} ${removal.below.records === 1 ? "registro" : "registros"}. `}
                                {removal.below.courses > 0 &&
                                    `También se eliminan sus ${removal.below.courses} ${removal.below.courses === 1 ? "sub-curso" : "sub-cursos"}. `}
                                Se borran las calificaciones de todos los periodos, para todos los alumnos, y no se
                                recuperan.
                            </p>
                            {removal.parent && (
                                <p className="mt-2">
                                    {removal.siblings > 0
                                        ? `La calificación de ${removal.parent.course.name} se recalcula con ${
                                              removal.siblings === 1
                                                  ? `${removal.info.article === "la" ? "la" : "el"} ${removal.info.one} que queda`
                                                  : `${removal.info.article === "la" ? "las" : "los"} ${removal.siblings} ${removal.info.many} que quedan`
                                          }.`
                                        : `${removal.parent.course.name} se queda sin ${removal.info.many} y conserva su calificación actual, que a partir de ahora se captura directamente.`}
                                </p>
                            )}
                            {subCourses.deleteError && <p className="text-error mt-2">{subCourses.deleteError}</p>}
                        </>
                    )
                }
                confirmLabel={removal ? `Eliminar ${removal.info.one}` : "Eliminar"}
                loading={subCourses.deleting}
                onClose={subCourses.closeDelete}
                onConfirm={subCourses.confirmDelete}
            />
        </div>
    );
}
