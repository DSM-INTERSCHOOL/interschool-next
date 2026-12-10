"use client";

import { Fragment, useEffect, useMemo, useState } from "react";

import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { FormulaPreview, FormulaPreviewCourse, FormulaValue } from "@/interfaces/IFormula";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { previewFormula } from "@/services/formula.service";

import { ErrorAlert, SelectField } from "../../components/FormFields";
import { useAcademicYearOptions } from "../../hooks/useCoreGroups";
import { StudentSearchField } from "../../student-enrollments/components/StudentSearchField";
import { fieldLabel, sortFields } from "../constants";

const shown = (value: FormulaValue) => {
    if (value === null || value === undefined || value === "") return <span className="text-base-content/40">—</span>;
    if (typeof value === "boolean") return value ? "verdadero" : "falso";
    if (typeof value === "number") return +value.toFixed(4);
    return value;
};

interface FormulaPreviewPanelProps {
    expression: string;
    disabled: boolean;
}

// The formula for a student in each of their courses of a year: what it
// reads, its variables and its results. Nothing is saved.
export function FormulaPreviewPanel({ expression, disabled }: FormulaPreviewPanelProps) {
    const { years, defaultYear } = useAcademicYearOptions();
    const [yearValue, setYearValue] = useState("");
    const [student, setStudent] = useState<CoreStudentResult | null>(null);
    const [preview, setPreview] = useState<FormulaPreview | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [onlyGraded, setOnlyGraded] = useState(true);
    const [open, setOpen] = useState<Set<string>>(new Set());

    useEffect(() => {
        if (!yearValue && defaultYear) setYearValue(defaultYear);
    }, [yearValue, defaultYear]);

    useEffect(() => {
        setPreview(null);
    }, [yearValue, student]);

    const personId = student?.person_internal_id ?? "";

    const run = async () => {
        if (!personId || !yearValue) return;
        try {
            setLoading(true);
            setError(null);
            setOpen(new Set());
            setPreview(
                await previewFormula({
                    schoolId: getOrgConfig().schoolId,
                    expression,
                    academicYearId: yearValue,
                    personId,
                }),
            );
        } catch (err) {
            setPreview(null);
            setError(getApiErrorMessage(err, "Error al probar la fórmula"));
        } finally {
            setLoading(false);
        }
    };

    // As a tree (each course below its parent, with its depth), as the API
    // orders them among siblings.
    const rows = useMemo(() => {
        const courses = preview?.courses ?? [];
        const ids = new Set(courses.map((course) => course.course_id));
        const children = new Map<string, FormulaPreviewCourse[]>();
        courses.forEach((course) => {
            const parent = course.parent_id && ids.has(course.parent_id) ? course.parent_id : "";
            children.set(parent, [...(children.get(parent) ?? []), course]);
        });
        const ordered: { course: FormulaPreviewCourse; depth: number }[] = [];
        // records by their number (else as they came)
        const recordOf = (course: FormulaPreviewCourse) =>
            course.record_number != null && course.record_number !== "" ? Number(course.record_number) : null;
        const visit = (parentId: string, depth: number) =>
            [...(children.get(parentId) ?? [])]
                .sort((a, b) => {
                    const ra = recordOf(a);
                    const rb = recordOf(b);
                    return ra != null && rb != null ? ra - rb : 0;
                })
                .forEach((course) => {
                    ordered.push({ course, depth });
                    visit(course.course_id, depth + 1);
                });
        visit("", 0);
        return ordered.filter(({ course }) => !onlyGraded || course.has_grades);
    }, [preview, onlyGraded]);
    const outputs = sortFields(preview?.outputs ?? []);

    const toggle = (courseId: string) =>
        setOpen((previous) => {
            const next = new Set(previous);
            if (next.has(courseId)) next.delete(courseId);
            else next.add(courseId);
            return next;
        });

    return (
        <div>
            <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-4">
                <SelectField
                    label="Ciclo escolar"
                    value={yearValue}
                    options={years}
                    onChange={setYearValue}
                    placeholder="Selecciona un ciclo"
                />
                <div className="md:col-span-2">
                    <StudentSearchField student={student} onSelect={setStudent} />
                </div>
                <button
                    type="button"
                    className="btn btn-outline"
                    disabled={disabled || !personId || !yearValue || loading}
                    onClick={run}>
                    {loading ? (
                        <span className="loading loading-spinner loading-sm"></span>
                    ) : (
                        <span className="iconify lucide--play size-4"></span>
                    )}
                    Probar
                </button>
            </div>
            <ErrorAlert message={error} />
            {preview && (
                <div className="mt-4">
                    <label className="label mb-2 cursor-pointer justify-start gap-2 text-sm">
                        <input
                            type="checkbox"
                            className="checkbox checkbox-sm"
                            checked={onlyGraded}
                            onChange={(e) => setOnlyGraded(e.target.checked)}
                        />
                        Solo cursos con calificaciones del alumno
                    </label>
                    <div className="border-base-300 rounded-box overflow-x-auto border">
                        <table className="table-sm table">
                            <thead className="bg-base-200">
                                <tr>
                                    <th>Grupo</th>
                                    <th>Clave</th>
                                    <th>Materia</th>
                                    {outputs.map((code) => (
                                        <th key={code} className="text-right" title={fieldLabel(code)}>
                                            {code}
                                        </th>
                                    ))}
                                    <th>Variables</th>
                                    <th className="w-10"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={outputs.length + 5}
                                            className="text-base-content/60 py-8 text-center">
                                            El alumno no tiene cursos{onlyGraded ? " con calificaciones" : ""} en este
                                            ciclo.
                                        </td>
                                    </tr>
                                ) : (
                                    rows.map(({ course, depth }) => (
                                        <Fragment key={course.course_id}>
                                            <tr>
                                                <td className="font-mono text-xs">{course.group_id}</td>
                                                <td className="font-mono text-xs">{course.subject_id}</td>
                                                <td
                                                    className={course.is_root ? "font-medium" : "text-base-content/80"}
                                                    style={{ paddingLeft: `${0.75 + depth * 1.25}rem` }}>
                                                    {course.record_number != null && course.record_number !== ""
                                                        ? `Registro ${course.record_number}`
                                                        : course.name}
                                                </td>
                                                {course.error ? (
                                                    <td colSpan={outputs.length + 1} className="text-error text-sm">
                                                        {course.error.message}
                                                    </td>
                                                ) : (
                                                    <>
                                                        {outputs.map((code) => (
                                                            <td
                                                                key={code}
                                                                className="text-right font-semibold tabular-nums">
                                                                {shown(course.outputs[code])}
                                                            </td>
                                                        ))}
                                                        <td className="text-xs">
                                                            {Object.entries(course.variables).map(([name, value]) => (
                                                                <span key={name} className="mr-3 whitespace-nowrap">
                                                                    <span className="text-base-content/60 lowercase">
                                                                        {name}
                                                                    </span>{" "}
                                                                    = {shown(value)}
                                                                </span>
                                                            ))}
                                                        </td>
                                                    </>
                                                )}
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="btn btn-ghost btn-xs"
                                                        title="Valores leídos"
                                                        onClick={() => toggle(course.course_id)}>
                                                        <span
                                                            className={`iconify size-4 ${open.has(course.course_id) ? "lucide--chevron-up" : "lucide--chevron-down"}`}></span>
                                                    </button>
                                                </td>
                                            </tr>
                                            {open.has(course.course_id) && (
                                                <tr className="bg-base-200/40">
                                                    <td colSpan={outputs.length + 5} className="text-xs">
                                                        <span className="text-base-content/60 mr-2">Lee:</span>
                                                        {course.reads.length === 0
                                                            ? "nada"
                                                            : course.reads.map((read, i) => (
                                                                  <span
                                                                      key={i}
                                                                      className="mr-3 inline-block font-mono whitespace-nowrap"
                                                                      title={
                                                                          read.course_id ?? "Sin curso de esa materia"
                                                                      }>
                                                                      {read.ref} = {shown(read.value)}
                                                                  </span>
                                                              ))}
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
