"use client";

import { useEffect, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { CoreStudentResult, GroupStudent } from "@/interfaces/IEnrollment";

import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { useAcademicYearOptions, useCoreGroups } from "../hooks/useCoreGroups";
import { studentFullName } from "../lib/enrollmentSync";
import { GroupEnrollmentDetails } from "../student-enrollments/components/GroupEnrollmentDetails";
import { StudentSearchField } from "../student-enrollments/components/StudentSearchField";
import { GroupEnrollmentForm } from "./components/GroupEnrollmentForm";
import { usePlacementCatalog } from "./hooks/usePlacementCatalog";
import { useStudentGroupEnrollments } from "./hooks/useStudentGroupEnrollments";

interface GroupEnrollmentsPageProps {
    initial: { year?: string };
}

// The form is closed, open for a new enrollment, or open on an existing one.
type Editing = null | { current: GroupStudent | null };

const isPartial = (row: GroupStudent) => row.program_year_id == null || row.academic_group_id == null;

// Group enrollment (core) of a student in an academic year: pick the year,
// then the student, then their placement (stage, program, modality, grade,
// group). Grade and group are optional: a partial enrollment can be
// completed later. Enrollment in courses is done in the grupo-materia and
// per-student screens.
export default function GroupEnrollmentsPage({ initial }: GroupEnrollmentsPageProps) {
    const { years, error: yearsError } = useAcademicYearOptions();
    const coreGroups = useCoreGroups();
    const catalog = usePlacementCatalog();
    const [yearValue, setYearValue] = useState(initial.year ?? "");
    const [student, setStudent] = useState<CoreStudentResult | null>(null);
    const [editing, setEditing] = useState<Editing>(null);
    const [pendingDrop, setPendingDrop] = useState<GroupStudent | null>(null);

    // Default to the most recent academic year.
    useEffect(() => {
        if (!yearValue && years.length > 0) setYearValue(years[0].value);
    }, [yearValue, years]);

    const year = years.find((option) => option.value === yearValue) ?? null;
    const { rows, loading, error, busy, actionError, message, save, drop } = useStudentGroupEnrollments(year, student);

    // A new year or student closes the form.
    useEffect(() => setEditing(null), [yearValue, student]);

    const ready = !!year && !!student;
    const catalogsLoading = catalog.loading || coreGroups.loading;

    return (
        <>
            <PageTitle title="Inscripción por grupo" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <ErrorAlert message={yearsError ?? coreGroups.error ?? catalog.error} />
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <SelectField
                                label="1. Ciclo escolar"
                                value={yearValue}
                                options={years}
                                onChange={setYearValue}
                                placeholder="Selecciona un ciclo"
                                disabled={!!busy}
                            />
                            {year ? (
                                <StudentSearchField student={student} onSelect={setStudent} className="md:col-span-2" />
                            ) : (
                                <p className="text-base-content/60 self-end pb-3 text-sm md:col-span-2">
                                    Elige el ciclo para buscar al alumno.
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                {ready && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-lg font-semibold">
                                    Inscripción de {studentFullName(student)} en el ciclo {yearValue}
                                </h2>
                                {!editing && (
                                    <button
                                        className="btn btn-primary btn-sm"
                                        onClick={() => setEditing({ current: null })}
                                        disabled={loading || !!busy || catalogsLoading}>
                                        <span className="iconify lucide--plus size-4"></span>
                                        {rows.length === 0 ? "Inscribir" : "Inscribir en otro nivel"}
                                    </button>
                                )}
                            </div>

                            <ErrorAlert message={error} />
                            <ErrorAlert message={actionError} />
                            {busy && (
                                <div className="alert alert-info mb-4">
                                    <span className="loading loading-spinner loading-sm"></span>
                                    <div>{busy}</div>
                                </div>
                            )}
                            {message && !busy && (
                                <div className="alert alert-success mb-4">
                                    <span className="iconify lucide--check-circle size-6"></span>
                                    <div>{message}</div>
                                </div>
                            )}

                            {loading ? (
                                <div className="flex justify-center py-8">
                                    <LoadingSpinner message="Cargando inscripción..." />
                                </div>
                            ) : rows.length === 0 ? (
                                <p className="text-base-content/60 py-8 text-center">
                                    El alumno no tiene inscripción en el ciclo {yearValue}.
                                </p>
                            ) : (
                                <div className="space-y-4">
                                    {rows.map((row, i) => (
                                        <div
                                            key={row.enrollment_id ?? i}
                                            className={i > 0 ? "border-base-300 border-t pt-4" : ""}>
                                            <div className="mb-3 flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium">
                                                        {row.academic_stage_description ?? row.academic_stage_key}
                                                    </span>
                                                    {isPartial(row) && (
                                                        <span className="badge badge-info badge-sm">parcial</span>
                                                    )}
                                                </div>
                                                <div className="flex gap-1">
                                                    <button
                                                        className="btn btn-ghost btn-xs"
                                                        onClick={() => setEditing({ current: row })}
                                                        disabled={!!busy || !!editing || catalogsLoading}>
                                                        <span className="iconify lucide--pencil size-4"></span>
                                                        {isPartial(row) ? "Completar" : "Editar"}
                                                    </button>
                                                    <button
                                                        className="btn btn-ghost btn-xs text-error"
                                                        onClick={() => setPendingDrop(row)}
                                                        disabled={!!busy || !!editing}>
                                                        <span className="iconify lucide--user-minus size-4"></span>
                                                        Dar de baja
                                                    </button>
                                                </div>
                                            </div>
                                            <GroupEnrollmentDetails enrollment={row} yearValue={yearValue} />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {year && student && editing && (
                    <GroupEnrollmentForm
                        key={editing.current?.enrollment_id ?? "new"}
                        catalog={catalog}
                        allGroups={coreGroups.allGroups}
                        yearId={year.id}
                        current={editing.current}
                        existing={rows}
                        saving={!!busy}
                        onCancel={() => setEditing(null)}
                        onSave={async (input) => {
                            if (await save(input, editing.current)) setEditing(null);
                        }}
                    />
                )}
            </div>

            <ConfirmModal
                isOpen={!!pendingDrop}
                title="Dar de baja"
                confirmLabel="Dar de baja"
                message={
                    <>
                        ¿Dar de baja la inscripción de <strong>{student ? studentFullName(student) : ""}</strong> en{" "}
                        <strong>
                            {pendingDrop?.academic_stage_description ?? pendingDrop?.academic_stage_key}
                            {pendingDrop?.academic_group_key ? ` (${pendingDrop.academic_group_key})` : ""}
                        </strong>{" "}
                        en el ciclo {yearValue}? Se elimina en el sistema central. Sus inscripciones a materias no
                        cambian.
                    </>
                }
                loading={!!busy}
                onClose={() => setPendingDrop(null)}
                onConfirm={async () => {
                    const row = pendingDrop;
                    setPendingDrop(null);
                    if (row) await drop(row);
                }}
            />
        </>
    );
}
