"use client";

import { Fragment, useEffect, useMemo, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";
import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { ReportCourse, ReportGrade, ReportTerm, StudentGradeReport } from "@/interfaces/IGrade";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getRecalcStatus, getStudentGradeReport } from "@/services/grade.service";

import { ErrorAlert, SelectField } from "../components/FormFields";
import { FieldPicker } from "../grades/components/FieldPicker";
import { DEFAULT_COLUMNS, GRADE_COLUMNS, isTextColumn } from "../grades/constants";
import { formatValue } from "../grades/lib/sheet";
import { useAcademicYearOptions } from "../hooks/useCoreGroups";
import { StudentGroupEnrollment } from "../student-enrollments/components/StudentGroupEnrollment";
import { StudentSearchField } from "../student-enrollments/components/StudentSearchField";

interface ReportNode {
    course: ReportCourse;
    children: ReportNode[];
}

const byPosition = (a: ReportNode, b: ReportNode) =>
    (a.course.position ?? 0) - (b.course.position ?? 0) ||
    Number(a.course.record_number ?? 0) - Number(b.course.record_number ?? 0) ||
    a.course.name.localeCompare(b.course.name, "es");

const buildTree = (report: StudentGradeReport): ReportNode[] => {
    const nodes = new Map(report.courses.map((course) => [course.course_id, { course, children: [] } as ReportNode]));
    report.relations.forEach(({ parent_id, child_id }) => {
        const parent = nodes.get(parent_id);
        const child = nodes.get(child_id);
        if (parent && child) parent.children.push(child);
    });
    const sort = (list: ReportNode[]): ReportNode[] => {
        list.sort(byPosition);
        list.forEach((node) => sort(node.children));
        return list;
    };
    return sort(report.courses.filter((c) => c.course_id === c.root_id).map((c) => nodes.get(c.course_id)!));
};

const allWithChildren = (nodes: ReportNode[]): string[] =>
    nodes.flatMap((node) => (node.children.length ? [node.course.course_id, ...allWithChildren(node.children)] : []));

// A record has its parent's name: it goes by its number.
const courseName = (course: ReportCourse) =>
    course.record_number != null && course.record_number !== "" ? `Registro ${course.record_number}` : course.name;

const fieldLabel = (field: GradeAttributeKey) => GRADE_COLUMNS.find(({ key }) => key === field)?.label ?? field;

const termKey = (stageId: string | null | undefined, termId: string) => `${stageId ?? ""}::${termId}`;

// As its course's config shows it (the API says); else as stored.
const shownMark = (grade: ReportGrade | undefined) => {
    if (!grade) return "";
    if (grade.display != null) return grade.display;
    if (grade.mark_letter) return grade.mark_letter;
    return grade.mark != null && grade.mark !== "" ? formatValue(String(grade.mark)) : "";
};

// A student's grades in an academic year: their group, and the courses they
// take (top subjects first, expandable to their sub-courses) with their grade
// in each term. A subject taken by blocks shows the block its grades come from,
// with the block's sub-courses below it.
export default function StudentGradesPage() {
    const { years, defaultYear, error: yearsError } = useAcademicYearOptions();
    const [yearValue, setYearValue] = useState("");
    const [student, setStudent] = useState<CoreStudentResult | null>(null);
    const [report, setReport] = useState<StudentGradeReport | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    // The student's calculated terms the API is still calculating (from
    // grades just saved): the report is loaded again once they're done.
    const [recalculating, setRecalculating] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const [fields, setFields] = useState<GradeAttributeKey[]>(DEFAULT_COLUMNS);

    // Default to the most recent academic year.
    useEffect(() => {
        if (!yearValue && defaultYear) setYearValue(defaultYear);
    }, [yearValue, defaultYear]);

    const personId = student?.person_internal_id ?? "";
    const coreYearId = years.find((option) => option.value === yearValue)?.id;

    useEffect(() => {
        setReport(null);
        setError(null);
        setExpanded(new Set());
        if (!personId || !yearValue) return;
        let cancelled = false;
        setLoading(true);
        getStudentGradeReport({ schoolId: getOrgConfig().schoolId, personId, academicYearId: yearValue })
            .then((data) => !cancelled && setReport(data))
            .catch(
                (err) =>
                    !cancelled && setError(getApiErrorMessage(err, "Error al consultar las calificaciones del alumno")),
            )
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [personId, yearValue, reloadKey]);

    useEffect(() => {
        setRecalculating(false);
        if (!personId) return;
        let stopped = false;
        let timer: ReturnType<typeof setTimeout>;
        let waited = false;
        const poll = async () => {
            try {
                const { pending } = await getRecalcStatus({ schoolId: getOrgConfig().schoolId, personIds: [personId] });
                if (stopped) return;
                if (pending === 0) {
                    setRecalculating(false);
                    if (waited) setReloadKey((key) => key + 1);
                    return;
                }
                waited = true;
                setRecalculating(true);
            } catch {
                // asked again later
            }
            if (!stopped) timer = setTimeout(poll, 2000);
        };
        poll();
        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    }, [personId, yearValue]);

    const tree = useMemo(() => (report ? buildTree(report) : []), [report]);
    const expandable = useMemo(() => allWithChildren(tree), [tree]);
    const terms = report?.terms ?? [];
    const manyStages = new Set(terms.map((term) => term.academic_stage_id)).size > 1;
    const gradeOf = useMemo(() => {
        const map = new Map<string, ReportGrade>();
        (report?.grades ?? []).forEach((grade) => map.set(`${grade.course_id}|${grade.term_id}`, grade));
        return map;
    }, [report]);
    const blockOf = useMemo(() => new Map((report?.blocks ?? []).map((row) => [row.course_id, row.block])), [report]);

    const toggle = (courseId: string) =>
        setExpanded((previous) => {
            const next = new Set(previous);
            if (next.has(courseId)) next.delete(courseId);
            else next.add(courseId);
            return next;
        });

    // A course shows the terms of its stage only.
    const appliesTo = (course: ReportCourse, term: ReportTerm) =>
        !course.academic_stage_id || course.academic_stage_id === term.academic_stage_id;

    const renderField = (grade: ReportGrade | undefined, field: GradeAttributeKey): React.ReactNode => {
        if (field === "mark") {
            const mark = shownMark(grade);
            if (grade?.mark_excluded)
                return (
                    <span className="text-base-content/50 italic" title="No cuenta">
                        {mark || "—"}
                    </span>
                );
            if (grade?.failing)
                return (
                    <span className="text-error font-semibold" title="Reprobada">
                        {mark}
                    </span>
                );
            return mark || <span className="text-base-content/30">—</span>;
        }
        const raw = grade?.[field];
        const value = raw != null && raw !== "" ? (isTextColumn(field) ? String(raw) : formatValue(String(raw))) : "";
        return value || <span className="text-base-content/30">—</span>;
    };

    const renderRow = (node: ReportNode, depth: number): React.ReactNode => {
        const { course } = node;
        const hasChildren = node.children.length > 0;
        const open = expanded.has(course.course_id);
        const block = course.divisible ? blockOf.get(course.course_id) : undefined;
        return (
            <Fragment key={course.course_id}>
                <tr className={depth === 0 ? "font-medium" : "text-sm"}>
                    <td
                        className={`font-mono text-xs font-normal whitespace-nowrap ${
                            course.block_id ? "text-info" : "text-base-content/70"
                        }`}
                        title={course.block_id ? `Sub-curso del bloque, grupo ${course.group_id}` : undefined}>
                        {course.block_id && <span className="iconify lucide--blocks mr-1 size-3 align-[-2px]"></span>}
                        {course.group_id}
                    </td>
                    <td className="text-base-content/70 font-mono text-xs font-normal whitespace-nowrap">
                        {course.subject_id}
                    </td>
                    <td className="min-w-72">
                        <div className="flex items-start gap-1" style={{ paddingLeft: `${depth * 1.25}rem` }}>
                            {hasChildren ? (
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-xs btn-square"
                                    onClick={() => toggle(course.course_id)}
                                    aria-expanded={open}
                                    aria-label={open ? `Contraer ${course.name}` : `Expandir ${course.name}`}>
                                    <span
                                        className={`iconify size-4 ${open ? "lucide--chevron-down" : "lucide--chevron-right"}`}></span>
                                </button>
                            ) : (
                                <span className="inline-block w-6 shrink-0"></span>
                            )}
                            <div className="flex flex-col">
                                <span>{courseName(course)}</span>
                                {course.divisible &&
                                    (block ? (
                                        <span
                                            className="text-info flex items-center gap-1 text-xs font-normal"
                                            title={`Sus calificaciones vienen del bloque ${block.name} (${block.group_id})`}>
                                            <span className="iconify lucide--blocks size-3"></span>
                                            {block.name}
                                        </span>
                                    ) : (
                                        <span
                                            className="text-warning flex items-center gap-1 text-xs font-normal"
                                            title="El alumno no tiene bloque: sus calificaciones no vienen de ningún bloque">
                                            <span className="iconify lucide--blocks size-3"></span>
                                            Sin bloque
                                        </span>
                                    ))}
                            </div>
                        </div>
                    </td>
                    {terms.flatMap((term) => {
                        const grade = appliesTo(course, term)
                            ? gradeOf.get(`${course.course_id}|${term.term_id}`)
                            : undefined;
                        return fields.map((field, index) => (
                            <td
                                key={`${termKey(term.academic_stage_id, term.term_id)}-${field}`}
                                className={`text-center whitespace-nowrap ${index === 0 ? "border-base-300 border-l" : ""} ${
                                    isTextColumn(field) ? "max-w-60 truncate text-left text-xs font-normal" : ""
                                }`}
                                title={isTextColumn(field) ? String(grade?.[field] ?? "") : undefined}>
                                {renderField(grade, field)}
                            </td>
                        ));
                    })}
                </tr>
                {open && node.children.map((child) => renderRow(child, depth + 1))}
            </Fragment>
        );
    };

    const ready = !!student && !!yearValue;
    // One field: the term's header says it all; more: a row with the fields.
    const headerRows = fields.length > 1 ? 2 : 1;

    return (
        <>
            <PageTitle title="Calificaciones del alumno" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <SelectField
                                label="Ciclo escolar"
                                value={yearValue}
                                options={years}
                                onChange={setYearValue}
                                placeholder="Selecciona un ciclo"
                            />
                            <StudentSearchField student={student} onSelect={setStudent} className="md:col-span-2" />
                        </div>
                        <ErrorAlert message={yearsError} />
                        {ready && (
                            <StudentGroupEnrollment
                                coreYearId={coreYearId}
                                coreStudentId={student?.id}
                                yearValue={yearValue}
                                showContact={false}
                            />
                        )}
                    </div>
                </div>

                {ready && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-lg font-semibold">
                                    Calificaciones
                                    {report && <span className="text-base-content/60 ml-2">({tree.length})</span>}
                                </h2>
                                {tree.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <FieldPicker selected={fields} onChange={setFields} />
                                        <button
                                            className="btn btn-ghost btn-sm"
                                            onClick={() => setExpanded(new Set(expandable))}
                                            disabled={expandable.length === 0}>
                                            <span className="iconify lucide--chevrons-up-down size-4"></span>
                                            Expandir todo
                                        </button>
                                        <button
                                            className="btn btn-ghost btn-sm"
                                            onClick={() => setExpanded(new Set())}
                                            disabled={expanded.size === 0}>
                                            <span className="iconify lucide--chevrons-down-up size-4"></span>
                                            Contraer todo
                                        </button>
                                    </div>
                                )}
                            </div>

                            <ErrorAlert message={error} />
                            {recalculating && (
                                <div className="alert alert-info mb-3">
                                    <span className="loading loading-spinner loading-sm"></span>
                                    <div>
                                        Se están actualizando periodos calculados de este alumno; la consulta se
                                        recargará al terminar.
                                    </div>
                                </div>
                            )}

                            {loading ? (
                                <div className="flex justify-center py-12">
                                    <LoadingSpinner message="Cargando calificaciones..." />
                                </div>
                            ) : !report ? null : tree.length === 0 ? (
                                <p className="text-base-content/60 py-12 text-center">
                                    El alumno no está inscrito en ninguna materia del ciclo {yearValue}.
                                </p>
                            ) : (
                                <div className="rounded-box border-base-300 overflow-x-auto border">
                                    <table className="table-zebra table">
                                        <thead className="bg-base-200 text-base-content border-base-300 border-b-2">
                                            <tr>
                                                <th rowSpan={headerRows} className="align-bottom">
                                                    Grupo
                                                </th>
                                                <th rowSpan={headerRows} className="align-bottom">
                                                    Clave
                                                </th>
                                                <th rowSpan={headerRows} className="min-w-72 align-bottom">
                                                    Materia
                                                </th>
                                                {terms.map((term) => (
                                                    <th
                                                        key={termKey(term.academic_stage_id, term.term_id)}
                                                        colSpan={fields.length}
                                                        className="border-base-300 border-l text-center whitespace-nowrap"
                                                        title={`Periodo ${term.term_id}${term.type ? ` · ${term.type}` : ""}`}>
                                                        {term.description || term.term_id}
                                                        {manyStages && (
                                                            <div className="text-base-content/60 text-xs font-normal">
                                                                {term.academic_stage_id}
                                                            </div>
                                                        )}
                                                    </th>
                                                ))}
                                            </tr>
                                            {headerRows > 1 && (
                                                <tr>
                                                    {terms.flatMap((term) =>
                                                        fields.map((field, index) => (
                                                            <th
                                                                key={`${termKey(term.academic_stage_id, term.term_id)}-${field}`}
                                                                className={`border-base-300 border-t text-center text-xs font-normal whitespace-nowrap ${index === 0 ? "border-l" : ""}`}>
                                                                {fieldLabel(field)}
                                                            </th>
                                                        )),
                                                    )}
                                                </tr>
                                            )}
                                        </thead>
                                        <tbody>{tree.map((node) => renderRow(node, 0))}</tbody>
                                    </table>
                                    {terms.length === 0 && (
                                        <p className="text-base-content/60 py-6 text-center text-sm">
                                            No hay periodos de calificación en el ciclo y nivel de las materias.
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
