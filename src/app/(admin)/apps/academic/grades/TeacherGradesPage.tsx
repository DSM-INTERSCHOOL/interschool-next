"use client";

import { useEffect, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { useAuthStore } from "@/store/useAuthStore";

import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { formatDateTime } from "../terms/constants";
import { GradeCapture } from "./components/GradeCapture";
import { SelectionFrame, optionLabel } from "./components/SelectionFrame";
import { TeacherSelection, useGradeCapture, useTeacherCourses, useTermWindow, useUnsavedWarning } from "./hooks";

type PendingChange = { field: keyof TeacherSelection; value: string } | null;

// Grade capture of the signed-in teacher: only the courses they teach, from
// the top course they teach down; closed terms are read-only.
export default function TeacherGradesPage() {
    const personId = useAuthStore((state) => state.personInternalId);
    const {
        selection,
        setField,
        yearOptions,
        courseOptions,
        termOptions,
        course,
        term,
        hasCourses,
        loading,
        termsLoading,
        error,
    } = useTeacherCourses(personId);
    const capture = useGradeCapture(course?.course_id ?? "", selection.termId);
    const { dirtyCount, discardChanges } = capture;
    // the term's dates, or the teacher's extension in the course
    const { closedReason, extension } = useTermWindow(
        selection.academicYearId,
        course?.academic_stage_id ?? "",
        selection.termId,
        course?.group_id ?? "",
        { personId, courseId: course?.course_id ?? "" },
    );
    const [pending, setPending] = useState<PendingChange>(null);

    useUnsavedWarning(dirtyCount > 0);

    const changeField = (field: keyof TeacherSelection, value: string) => {
        if (dirtyCount > 0) setPending({ field, value });
        else setField(field, value);
    };

    const ready = !!course && !!selection.termId;
    // Once the course and term are chosen, the selection folds into a summary
    // so the capture starts near the top; changing either chooses again.
    const [collapsed, setCollapsed] = useState(false);
    useEffect(() => {
        setCollapsed(ready);
    }, [ready, course?.course_id, selection.termId]);

    return (
        <>
            <PageTitle title="Mis calificaciones" />
            <div className="mt-6 space-y-6">
                <SelectionFrame
                    collapsed={collapsed}
                    onToggle={() => setCollapsed((prev) => !prev)}
                    canCollapse={ready}
                    items={[
                        { label: "Ciclo", value: optionLabel(yearOptions, selection.academicYearId) },
                        { label: "Materia", value: optionLabel(courseOptions, selection.courseId), wide: true },
                        { label: "Periodo", value: optionLabel(termOptions, selection.termId) },
                    ]}>
                    <ErrorAlert message={error} />
                    {loading ? (
                        <div className="flex justify-center py-6">
                            <LoadingSpinner message="Cargando tus materias..." />
                        </div>
                    ) : !personId ? (
                        <p className="text-base-content/60">No se pudo identificar a la persona de la sesión.</p>
                    ) : !hasCourses ? (
                        <p className="text-base-content/60">No tienes materias asignadas como profesor.</p>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-[10rem_minmax(0,1fr)_14rem]">
                            <SelectField
                                label="Ciclo escolar"
                                value={selection.academicYearId}
                                options={yearOptions}
                                onChange={(value) => changeField("academicYearId", value)}
                                placeholder="Selecciona un ciclo"
                            />
                            <SelectField
                                label="Materia"
                                value={selection.courseId}
                                options={courseOptions}
                                onChange={(value) => changeField("courseId", value)}
                                placeholder={
                                    courseOptions.length === 0 ? "Sin materias en el ciclo" : "Selecciona una materia"
                                }
                                disabled={courseOptions.length === 0}
                            />
                            <SelectField
                                label="Periodo"
                                value={selection.termId}
                                options={termOptions}
                                onChange={(value) => changeField("termId", value)}
                                placeholder={
                                    termsLoading
                                        ? "Cargando periodos..."
                                        : !course
                                          ? "Elige la materia"
                                          : termOptions.length === 0
                                            ? "No hay periodos"
                                            : "Selecciona un periodo"
                                }
                                disabled={termsLoading || termOptions.length === 0}
                            />
                        </div>
                    )}
                </SelectionFrame>

                {ready && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            {extension && (
                                <div className="alert alert-info mb-3">
                                    <span className="iconify lucide--calendar-clock size-5"></span>
                                    <div>
                                        Tienes la captura extendida hasta el {formatDateTime(extension.closing_time)}
                                        {extension.reason ? ` (${extension.reason})` : ""}.
                                    </div>
                                </div>
                            )}
                            <GradeCapture
                                capture={capture}
                                termLabel={term?.description || selection.termId}
                                readOnlyReason={closedReason ? `${closedReason} Solo puedes consultar.` : null}
                            />
                        </div>
                    </div>
                )}
            </div>

            <ConfirmModal
                isOpen={pending !== null}
                title="Cambios sin guardar"
                message={`Hay ${dirtyCount} ${dirtyCount === 1 ? "calificación" : "calificaciones"} sin guardar. ¿Descartarlas?`}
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
