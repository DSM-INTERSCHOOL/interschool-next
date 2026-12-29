"use client";

import { useEffect, useState } from "react";

import { PageTitle } from "@/components/PageTitle";

import { CampusField } from "../components/CampusField";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { GroupNarrowingFields } from "../components/GroupNarrowingFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import { GradeCapture } from "./components/GradeCapture";
import { SelectionFrame, optionLabel } from "./components/SelectionFrame";
import {
    GradeSelection,
    useGradeCapture,
    useGradeFilters,
    useRecordTermClosed,
    useTermWindow,
    useUnsavedWarning,
} from "./hooks";

type PendingChange = { field: keyof GradeSelection; value: string } | null;

export default function GradesPage() {
    const campus = useCampusSelection();
    const { stages } = useAcademicOptions(campus.filter);
    const {
        selection,
        setField,
        years,
        programs,
        modalities,
        programYears,
        gradeAsk,
        groups,
        courseOptions,
        termOptions,
        coursesLoading,
        termsLoading,
        course,
        term,
        error: filtersError,
    } = useGradeFilters(campus.filter);
    // the administrative capture: not bound by the terms' dates
    const capture = useGradeCapture(course?.course_id ?? "", selection.termId, "ADMIN");
    const { dirtyCount, discardChanges } = capture;
    const { closedReason, term: groupTerm } = useTermWindow(
        selection.academicYearId,
        selection.academicStageId,
        selection.termId,
        selection.groupId,
    );
    // closed in the academic record too: what is captured waits for its authorization
    const recordClosed = useRecordTermClosed(groupTerm);
    const [pending, setPending] = useState<PendingChange>(null);

    // Changing the course or term with unsaved grades asks first.
    const changeField = (field: keyof GradeSelection, value: string) => {
        if (dirtyCount > 0) setPending({ field, value });
        else setField(field, value);
    };

    useUnsavedWarning(dirtyCount > 0);

    const ready = !!course && !!selection.termId;
    // Once the course and term are chosen, the selection folds into a summary
    // so the capture starts near the top; changing either chooses again.
    const [collapsed, setCollapsed] = useState(false);
    useEffect(() => {
        setCollapsed(ready);
    }, [ready, course?.course_id, selection.termId]);

    return (
        <>
            <PageTitle title="Captura de calificaciones" />
            <div className="mt-6 space-y-6">
                <SelectionFrame
                    collapsed={collapsed}
                    onToggle={() => setCollapsed((prev) => !prev)}
                    canCollapse={ready}
                    items={[
                        { label: "Ciclo", value: optionLabel(years, selection.academicYearId) },
                        ...(campus.options.length > 1
                            ? [
                                  {
                                      label: "Plantel",
                                      value: optionLabel(
                                          campus.options,
                                          campus.byStage
                                              ? (campus.campusOfStage(selection.academicStageId) ?? "")
                                              : campus.campusId,
                                      ),
                                  },
                              ]
                            : []),
                        { label: "Nivel", value: optionLabel(stages, selection.academicStageId) },
                        { label: "Programa", value: optionLabel(programs, selection.programId) },
                        { label: "Modalidad", value: optionLabel(modalities, selection.modalityId) },
                        { label: "Grado", value: optionLabel(programYears, selection.programYearKey) },
                        { label: "Grupo", value: optionLabel(groups, selection.groupId) },
                        { label: "Materia", value: optionLabel(courseOptions, selection.courseId), wide: true },
                        { label: "Periodo", value: optionLabel(termOptions, selection.termId) },
                    ]}>
                    <ErrorAlert message={filtersError} />
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
                        <SelectField
                            label="Ciclo escolar"
                            value={selection.academicYearId}
                            options={years}
                            onChange={(value) => changeField("academicYearId", value)}
                            placeholder="Selecciona un ciclo"
                        />
                        <CampusField campus={campus} onChange={() => changeField("academicStageId", "")} />
                        <SelectField
                            label="Nivel"
                            value={selection.academicStageId}
                            options={stages}
                            onChange={(value) => changeField("academicStageId", value)}
                            placeholder="Selecciona un nivel"
                        />
                        {/* Program, modality and grade of the chosen stage, when it has them */}
                        {selection.academicStageId && (
                            <GroupNarrowingFields
                                values={selection}
                                programs={programs}
                                modalities={modalities}
                                programYears={programYears}
                                onChange={changeField}
                                gradeAsk={gradeAsk}
                            />
                        )}
                        <SelectField
                            label="Grupo"
                            value={selection.groupId}
                            options={groups}
                            onChange={(value) => changeField("groupId", value)}
                            placeholder={selection.academicStageId ? "Selecciona un grupo" : "Elige primero el nivel"}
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
                </SelectionFrame>

                {ready && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <GradeCapture
                                capture={capture}
                                termLabel={term?.description || selection.termId}
                                notice={
                                    recordClosed
                                        ? `${closedReason ?? ""} Este periodo ya está cerrado en el historial académico: ` +
                                          "puedes capturar la corrección, pero no llegará al historial hasta que se " +
                                          'autorice en "Cierre de ciclo" → "Cambios después del cierre".'
                                        : closedReason
                                          ? `${closedReason} Como administrador puedes seguir capturando.`
                                          : null
                                }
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
