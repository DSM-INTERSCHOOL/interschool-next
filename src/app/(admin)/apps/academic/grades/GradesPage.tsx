"use client";

import { KeyboardEvent, useEffect, useMemo, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";

import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { GroupNarrowingFields } from "../components/GroupNarrowingFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { GradeSelection, checkCell, useGradeFilters, useGradeSheet } from "./hooks";

type PendingChange = { field: keyof GradeSelection; value: string } | null;

// Enter / arrow keys move between students in the same column.
const moveFocus = (e: KeyboardEvent<HTMLInputElement>) => {
    const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" || e.key === "Enter" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const { row, col } = e.currentTarget.dataset;
    const next = document.querySelector<HTMLInputElement>(`input[data-col="${col}"][data-row="${Number(row) + step}"]`);
    next?.focus();
    next?.select();
};

export default function GradesPage() {
    const { stages } = useAcademicOptions();
    const {
        selection,
        setField,
        years,
        programs,
        modalities,
        programYears,
        groups,
        courseOptions,
        termOptions,
        coursesLoading,
        termsLoading,
        course,
        term,
        error: filtersError,
    } = useGradeFilters();
    const {
        rows,
        columns,
        showAllColumns,
        setShowAllColumns,
        bounds,
        dirtyCount,
        errorCount,
        isDirty,
        updateCell,
        discardChanges,
        handleSave,
        loading,
        saving,
        error,
        saveError,
        savedMessage,
    } = useGradeSheet(course, selection.termId);
    const [pending, setPending] = useState<PendingChange>(null);

    // Changing the course or term with unsaved grades asks first.
    const changeField = (field: keyof GradeSelection, value: string) => {
        if (dirtyCount > 0) setPending({ field, value });
        else setField(field, value);
    };

    useEffect(() => {
        if (dirtyCount === 0) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirtyCount]);

    const summary = useMemo(() => {
        const marks = rows.map((row) => row.original.mark).filter((mark) => mark !== "" && !Number.isNaN(Number(mark)));
        const average = marks.length ? marks.reduce((sum, mark) => sum + Number(mark), 0) / marks.length : null;
        const failed = bounds ? marks.filter((mark) => Number(mark) < bounds.passing).length : null;
        return { graded: rows.filter((row) => row.gradeId).length, average, failed };
    }, [rows, bounds]);

    const ready = !!course && !!selection.termId;

    return (
        <>
            <PageTitle title="Captura de calificaciones" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <ErrorAlert message={filtersError} />
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
                            <SelectField
                                label="Ciclo escolar"
                                value={selection.academicYearId}
                                options={years}
                                onChange={(value) => changeField("academicYearId", value)}
                                placeholder="Selecciona un ciclo"
                            />
                            <SelectField
                                label="Nivel"
                                value={selection.academicStageId}
                                options={stages}
                                onChange={(value) => changeField("academicStageId", value)}
                                placeholder="Selecciona un nivel"
                            />
                            <GroupNarrowingFields
                                values={selection}
                                programs={programs}
                                modalities={modalities}
                                programYears={programYears}
                                onChange={changeField}
                            />
                            <SelectField
                                label="Grupo"
                                value={selection.groupId}
                                options={groups}
                                onChange={(value) => changeField("groupId", value)}
                                placeholder={
                                    selection.academicStageId ? "Selecciona un grupo" : "Elige primero el nivel"
                                }
                                disabled={!selection.academicStageId}
                            />
                            <SelectField
                                label="Materia"
                                value={selection.courseId}
                                options={courseOptions}
                                onChange={(value) => changeField("courseId", value)}
                                placeholder={
                                    coursesLoading
                                        ? "Cargando materias..."
                                        : !selection.academicYearId || !selection.groupId
                                          ? "Elige ciclo y grupo"
                                          : courseOptions.length === 0
                                            ? "El grupo no tiene materias en el ciclo"
                                            : "Selecciona una materia"
                                }
                                disabled={coursesLoading || courseOptions.length === 0}
                            />
                            <SelectField
                                label="Periodo"
                                value={selection.termId}
                                options={termOptions}
                                onChange={(value) => changeField("termId", value)}
                                placeholder={
                                    termsLoading
                                        ? "Cargando periodos..."
                                        : !selection.academicYearId || !selection.academicStageId
                                          ? "Elige ciclo y nivel"
                                          : termOptions.length === 0
                                            ? "No hay periodos en el ciclo"
                                            : "Selecciona un periodo"
                                }
                                disabled={termsLoading || termOptions.length === 0}
                            />
                        </div>
                    </div>
                </div>

                {ready && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <div className="mb-2 flex flex-wrap items-start justify-between gap-4">
                                <div>
                                    <h2 className="text-lg font-semibold">{course.name}</h2>
                                    <p className="text-base-content/70 text-sm">
                                        Grupo {course.group_id} · Periodo {term?.description ?? selection.termId}
                                        {bounds && (
                                            <>
                                                {" "}
                                                · Escala {bounds.min}–{bounds.max}, aprobatoria {bounds.passing}
                                            </>
                                        )}
                                    </p>
                                </div>
                                <label className="label cursor-pointer gap-2">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-sm"
                                        checked={showAllColumns}
                                        onChange={(e) => setShowAllColumns(e.target.checked)}
                                    />
                                    <span className="label-text">Mostrar nota y extras</span>
                                </label>
                            </div>

                            <ErrorAlert message={error} />
                            <ErrorAlert message={saveError} />
                            {savedMessage && (
                                <div className="alert alert-success mb-4">
                                    <span className="iconify lucide--check-circle size-6"></span>
                                    <div>{savedMessage}</div>
                                </div>
                            )}

                            {loading ? (
                                <div className="flex justify-center py-16">
                                    <LoadingSpinner message="Cargando calificaciones..." />
                                </div>
                            ) : rows.length === 0 ? (
                                <p className="text-base-content/60 py-12 text-center">
                                    No hay alumnos inscritos en esta materia
                                </p>
                            ) : (
                                <>
                                    <div className="overflow-x-auto">
                                        <table className="table-zebra table-sm table w-full">
                                            <thead>
                                                <tr>
                                                    <th className="w-10">#</th>
                                                    <th>Matrícula</th>
                                                    <th>Alumno</th>
                                                    {columns.map(({ key, label }) => (
                                                        <th key={key} className="text-center">
                                                            {label}
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {rows.map((row, rowIndex) => {
                                                    const changed = isDirty(row);
                                                    return (
                                                        <tr key={row.personId}>
                                                            <td className="text-base-content/60">
                                                                <span className="flex items-center gap-1">
                                                                    {rowIndex + 1}
                                                                    {changed && (
                                                                        <span
                                                                            className="bg-warning inline-block size-2 rounded-full"
                                                                            title="Sin guardar"></span>
                                                                    )}
                                                                    {row.saveMessage && (
                                                                        <span
                                                                            className="iconify lucide--alert-triangle text-warning size-4"
                                                                            title={row.saveMessage}></span>
                                                                    )}
                                                                </span>
                                                            </td>
                                                            <td className="font-mono text-sm">{row.personId}</td>
                                                            <td className="min-w-56">{row.personName}</td>
                                                            {columns.map(({ key, label }, colIndex) => {
                                                                const value = row.values[key];
                                                                const issue = checkCell(key, value, bounds);
                                                                const failing =
                                                                    key === "mark" &&
                                                                    !issue &&
                                                                    bounds &&
                                                                    value.trim() !== "" &&
                                                                    Number(value) < bounds.passing;
                                                                return (
                                                                    <td key={key} className="text-center">
                                                                        <input
                                                                            type="text"
                                                                            inputMode={
                                                                                key === "mark" || key === "absence"
                                                                                    ? "decimal"
                                                                                    : "text"
                                                                            }
                                                                            className={`input input-sm text-center ${key === "note" ? "w-40" : "w-20"} ${
                                                                                issue?.level === "error"
                                                                                    ? "input-error"
                                                                                    : issue
                                                                                      ? "input-warning"
                                                                                      : ""
                                                                            } ${failing ? "text-error font-semibold" : ""} ${
                                                                                value !== row.original[key]
                                                                                    ? "bg-warning/10"
                                                                                    : ""
                                                                            }`}
                                                                            value={value}
                                                                            onChange={(e) =>
                                                                                updateCell(
                                                                                    row.personId,
                                                                                    key,
                                                                                    e.target.value,
                                                                                )
                                                                            }
                                                                            onKeyDown={moveFocus}
                                                                            onFocus={(e) => e.target.select()}
                                                                            data-row={rowIndex}
                                                                            data-col={colIndex}
                                                                            title={issue?.message}
                                                                            aria-label={`${label} de ${row.personName}`}
                                                                        />
                                                                    </td>
                                                                );
                                                            })}
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                                        <p className="text-base-content/70 text-sm">
                                            {rows.length} alumnos · {summary.graded} con calificación
                                            {summary.average !== null && <> · promedio {summary.average.toFixed(1)}</>}
                                            {summary.failed !== null && summary.failed > 0 && (
                                                <> · {summary.failed} reprobados</>
                                            )}
                                        </p>
                                        <div className="flex items-center gap-2">
                                            {dirtyCount > 0 && (
                                                <span className="text-sm">
                                                    {dirtyCount} {dirtyCount === 1 ? "alumno" : "alumnos"} con cambios
                                                    {errorCount > 0 && (
                                                        <span className="text-error"> · {errorCount} con error</span>
                                                    )}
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
                                    </div>
                                    <p className="text-base-content/50 mt-2 text-xs">
                                        Enter o las flechas ↑ ↓ pasan al siguiente alumno. Dejar todos los campos de un
                                        alumno vacíos borra su calificación del periodo.
                                    </p>
                                </>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <ConfirmModal
                isOpen={pending !== null}
                title="Cambios sin guardar"
                message={`Hay ${dirtyCount} ${dirtyCount === 1 ? "alumno" : "alumnos"} con calificaciones sin guardar. ¿Descartarlas?`}
                confirmLabel="Descartar cambios"
                onClose={() => setPending(null)}
                onConfirm={() => {
                    if (pending) {
                        discardChanges();
                        setField(pending.field, pending.value);
                    }
                    setPending(null);
                }}
            />
        </>
    );
}
