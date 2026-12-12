"use client";

import { useEffect, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { CoreStudentResult, GroupStudent } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import {
    GroupChangePreview,
    GroupChangeResult,
    applyGroupChange,
    getStudentCourseSummary,
    previewGroupChange,
} from "@/services/enrollment.service";
import {
    EnrollmentEventCourse,
    EnrollmentOperation,
    EnrollmentOperationInput,
    GroupEnrollmentEvent,
} from "@/services/group-student.service";

import { ErrorAlert, SelectField } from "../components/FormFields";
import { useAcademicYearOptions, useCoreGroups } from "../hooks/useCoreGroups";
import { ensureCoursePerson, studentFullName } from "../lib/enrollmentSync";
import { GroupEnrollmentDetails } from "../student-enrollments/components/GroupEnrollmentDetails";
import { StudentSearchField } from "../student-enrollments/components/StudentSearchField";
import { EnrollmentOperationModal, OperationCourse } from "./components/EnrollmentOperationModal";
import { GroupChangeChoice, GroupChangeModal } from "./components/GroupChangeModal";
import { GroupCoursesModal, GroupCoursesPlacement } from "./components/GroupCoursesModal";
import { GroupEnrollmentForm } from "./components/GroupEnrollmentForm";
import { usePlacementCatalog } from "./hooks/usePlacementCatalog";
import { PlacementInput, WITHDRAWN } from "./hooks/useStudentGroupEnrollments";
import { useStudentGroupEnrollments } from "./hooks/useStudentGroupEnrollments";

interface GroupEnrollmentsPageProps {
    initial: { year?: string };
}

// The form is closed, open for a new enrollment, or open on an existing one.
type Editing = null | { current: GroupStudent | null };

// A change of group waiting for the user to confirm what happens to the
// courses of the old one.
interface PendingChange {
    input: PlacementInput;
    current: GroupStudent;
    oldGroup: string;
    placement: GroupCoursesPlacement | null; // null: left without a group
    preview: GroupChangePreview;
}

// A withdrawal, reactivation or cancellation waiting for its data (dates,
// reason), with the student's courses it touches.
interface PendingOperation {
    row: GroupStudent;
    operation: EnrollmentOperation;
    courses: OperationCourse[];
}

const isPartial = (row: GroupStudent) => row.program_year_id == null || row.academic_group_id == null;
const isWithdrawn = (row: GroupStudent) => row.enrollment_status === WITHDRAWN;

const asCourses = (courses: EnrollmentEventCourse[]): OperationCourse[] =>
    courses
        // a block's grades are its divisible course's
        .filter((course) => course.subject_type !== "BLOQUE")
        .map((course) => ({
            key: course.course_id,
            name: course.name,
            detail: course.subject_id ?? undefined,
            grades: course.grades,
        }));

const OPERATION_LABELS: Record<EnrollmentOperation, { label: string; badge: string }> = {
    BAJA: { label: "Baja", badge: "badge-warning" },
    REACTIVACION: { label: "Reactivación", badge: "badge-success" },
    CANCELACION: { label: "Cancelación", badge: "badge-error" },
};

const formatDate = (value: string | null) => (value ? value.slice(0, 10).split("-").reverse().join("/") : "—");

const coursePerson = (student: CoreStudentResult) => ({
    person_internal_id: student.person_internal_id,
    person_id: student.id,
    legacy_person_id: student.legacy_person_id,
    given_name: student.given_name,
    paternal_name: student.paternal_name,
    maternal_name: student.maternal_name,
});

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// What a change of group or a drop did to the student's courses.
const coursesResult = (result: GroupChangeResult) =>
    [
        result.moved > 0 && `${plural(result.moved, "calificación trasladada", "calificaciones trasladadas")}`,
        result.deleted > 0 && `${plural(result.deleted, "calificación eliminada", "calificaciones eliminadas")}`,
        result.dropped > 0 && `baja en ${plural(result.dropped, "materia", "materias")}`,
        result.enrolled > 0 && `${plural(result.enrolled, "inscripción a materia", "inscripciones a materias")}`,
    ]
        .filter(Boolean)
        .join(" · ");

// Group enrollment (core) of a student in an academic year: pick the year,
// then the student, then their placement (stage, program, modality, grade,
// group). Grade and group are optional: a partial enrollment can be
// completed later. Saving one with a group asks to enroll the student in the
// group's subjects too (GroupCoursesModal); other courses are enrolled in the
// grupo-materia and per-student screens. Changing the group takes the
// student out of the old group's subjects (asking what happens to their
// grades). "Dar de baja" withdraws the enrollment (reversible: the grades are
// kept, and "Reactivar" brings it back in the same group) or cancels it
// (final: the grades are deleted); each operation is listed with its dates
// and reason.
export default function GroupEnrollmentsPage({ initial }: GroupEnrollmentsPageProps) {
    const { years, defaultYear, error: yearsError } = useAcademicYearOptions({ keep: initial.year });
    const coreGroups = useCoreGroups();
    const catalog = usePlacementCatalog();
    const [yearValue, setYearValue] = useState(initial.year ?? "");
    const [student, setStudent] = useState<CoreStudentResult | null>(null);
    const [editing, setEditing] = useState<Editing>(null);
    const [pendingOperation, setPendingOperation] = useState<PendingOperation | null>(null);
    const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);
    // the student's courses being read or changed (course-graph), and its error
    const [working, setWorking] = useState(false);
    const [coursesError, setCoursesError] = useState<string | null>(null);
    // the group just saved, whose subjects are offered; then what was done
    const [groupCourses, setGroupCourses] = useState<GroupCoursesPlacement | null>(null);
    const [coursesMessage, setCoursesMessage] = useState<string | null>(null);

    // Default to the most recent academic year.
    useEffect(() => {
        if (!yearValue && defaultYear) setYearValue(defaultYear);
    }, [yearValue, defaultYear]);

    const year = years.find((option) => option.value === yearValue) ?? null;
    const { rows, events, loading, error, busy, actionError, message, save, operate } = useStudentGroupEnrollments(
        year,
        student,
    );

    // A new year or student closes the form.
    useEffect(() => {
        setEditing(null);
        setCoursesMessage(null);
        setCoursesError(null);
    }, [yearValue, student]);

    // The placement saved, by the keys course-graph uses (null: no group).
    const coursesPlacement = (input: PlacementInput): GroupCoursesPlacement | null => {
        const group = coreGroups.allGroups.find((item) => item.id === input.groupId);
        const stage = catalog.stages.find((item) => item.id === input.stageId);
        if (!group || !stage) return null;
        const programYear = catalog.programYears.find((item) => item.id === input.programYearId);
        return {
            yearKey: yearValue,
            stageKey: stage.academic_stage_key,
            groupKey: group.academic_group_key,
            programKey: input.programId != null ? (coreGroups.programKeys.get(input.programId) ?? null) : null,
            modalityKey: input.modalityId != null ? (coreGroups.modalityKeys.get(input.modalityId) ?? null) : null,
            programYearKey: programYear?.program_year_key ?? null,
        };
    };

    // Saves the placement. When an enrollment with a group changes to another
    // group (or to none) and the student has courses of the old one, it asks
    // first what happens to them (GroupChangeModal); otherwise it offers the
    // new group's subjects (GroupCoursesModal).
    const handleSave = async (input: PlacementInput, current: GroupStudent | null) => {
        setCoursesMessage(null);
        setCoursesError(null);
        const placement = coursesPlacement(input);
        const oldGroup = current?.academic_group_key ?? null;
        if (student && current && oldGroup && placement?.groupKey !== oldGroup) {
            const { schoolId } = getOrgConfig();
            const personId = student.person_internal_id;
            setWorking(true);
            try {
                const preview: GroupChangePreview = placement
                    ? await previewGroupChange({
                          schoolId,
                          personId,
                          academicYearId: yearValue,
                          oldGroupId: oldGroup,
                          newPlacement: {
                              academic_stage_id: placement.stageKey,
                              academic_program_id: placement.programKey,
                              academic_modality_id: placement.modalityKey,
                              program_year_id: placement.programYearKey,
                              group_id: placement.groupKey,
                          },
                      })
                    : {
                          old_courses: (
                              await getStudentCourseSummary({
                                  schoolId,
                                  personId,
                                  academicYearId: yearValue,
                                  groupId: oldGroup,
                              })
                          )
                              .filter((course) => course.subject_type !== "BLOQUE")
                              .map((course) => ({ ...course, equivalent: null })),
                          new_courses: [],
                      };
                if (preview.old_courses.length > 0) {
                    setPendingChange({ input, current, oldGroup, placement, preview });
                    return;
                }
            } catch (err) {
                setCoursesError(getApiErrorMessage(err, "No se pudieron leer las materias del alumno"));
                return;
            } finally {
                setWorking(false);
            }
        }
        if (!(await save(input, current))) return;
        setEditing(null);
        setGroupCourses(placement);
    };

    // The change of group confirmed: the placement is saved, then the old
    // group's courses are moved or dropped and the new one's enrolled in.
    const confirmChange = async (choice: GroupChangeChoice) => {
        if (!pendingChange || !student) return;
        const { input, current } = pendingChange;
        setWorking(true);
        try {
            if (!(await save(input, current))) {
                setPendingChange(null);
                return;
            }
            setEditing(null);
            await ensureCoursePerson(coursePerson(student));
            const result = await applyGroupChange({
                schoolId: getOrgConfig().schoolId,
                personId: student.person_internal_id,
                ...choice,
            });
            setCoursesMessage(coursesResult(result) || null);
        } catch (err) {
            setCoursesError(
                getApiErrorMessage(err, "Se guardó la inscripción, pero no se pudieron cambiar sus materias"),
            );
        } finally {
            setWorking(false);
            setPendingChange(null);
        }
    };

    // "Dar de baja" (or cancel) an active enrollment: the student's courses of
    // the year, with their grades; "Reactivar" or cancel a withdrawn one: the
    // courses it left (kept with its last baja).
    const askOperation = async (row: GroupStudent, operation: EnrollmentOperation) => {
        setCoursesMessage(null);
        setCoursesError(null);
        if (isWithdrawn(row)) {
            const lastWithdrawal = events.find(
                (event) => event.group_enrollment_id === row.enrollment_id && event.operation === "BAJA",
            );
            return setPendingOperation({ row, operation, courses: asCourses(lastWithdrawal?.snapshot.courses ?? []) });
        }
        if (!student) return;
        setWorking(true);
        try {
            const courses = await getStudentCourseSummary({
                schoolId: getOrgConfig().schoolId,
                personId: student.person_internal_id,
                academicYearId: yearValue,
            });
            setPendingOperation({ row, operation, courses: asCourses(courses) });
        } catch (err) {
            setCoursesError(getApiErrorMessage(err, "No se pudieron leer las materias del alumno"));
        } finally {
            setWorking(false);
        }
    };

    const confirmOperation = async (operation: EnrollmentOperation, input: EnrollmentOperationInput) => {
        if (!pendingOperation) return;
        if (await operate(pendingOperation.row, operation, input)) setPendingOperation(null);
    };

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
                            <ErrorAlert message={coursesError} />
                            {busy && (
                                <div className="alert alert-info mb-4">
                                    <span className="loading loading-spinner loading-sm"></span>
                                    <div>{busy}</div>
                                </div>
                            )}
                            {message && !busy && (
                                <div className="alert alert-success mb-4">
                                    <span className="iconify lucide--check-circle size-6"></span>
                                    <div>
                                        {message}
                                        {coursesMessage && <div>{coursesMessage}</div>}
                                    </div>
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
                                                    {isWithdrawn(row) ? (
                                                        <span className="badge badge-warning badge-sm">baja</span>
                                                    ) : (
                                                        isPartial(row) && (
                                                            <span className="badge badge-info badge-sm">parcial</span>
                                                        )
                                                    )}
                                                </div>
                                                {isWithdrawn(row) ? (
                                                    <div className="flex gap-1">
                                                        <button
                                                            className="btn btn-ghost btn-xs text-primary"
                                                            onClick={() => askOperation(row, "REACTIVACION")}
                                                            disabled={!!busy || !!editing || working}>
                                                            <span className="iconify lucide--rotate-ccw size-4"></span>
                                                            Reactivar
                                                        </button>
                                                        <button
                                                            className="btn btn-ghost btn-xs text-error"
                                                            onClick={() => askOperation(row, "CANCELACION")}
                                                            disabled={!!busy || !!editing || working}>
                                                            <span className="iconify lucide--x-circle size-4"></span>
                                                            Cancelar inscripción
                                                        </button>
                                                    </div>
                                                ) : (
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
                                                            onClick={() => askOperation(row, "BAJA")}
                                                            disabled={!!busy || !!editing || working}>
                                                            <span className="iconify lucide--user-minus size-4"></span>
                                                            Dar de baja
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                            <GroupEnrollmentDetails enrollment={row} yearValue={yearValue} />
                                        </div>
                                    ))}
                                </div>
                            )}

                            {!loading && events.length > 0 && <EnrollmentEvents events={events} />}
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
                        saving={!!busy || working}
                        onCancel={() => setEditing(null)}
                        onSave={(input) => handleSave(input, editing.current)}
                    />
                )}
            </div>

            {student && groupCourses && (
                <GroupCoursesModal
                    student={student}
                    placement={groupCourses}
                    onClose={(done) => {
                        setGroupCourses(null);
                        setCoursesMessage(done);
                    }}
                />
            )}

            {student && pendingChange && (
                <GroupChangeModal
                    studentName={studentFullName(student)}
                    oldGroup={pendingChange.oldGroup}
                    newGroup={pendingChange.placement?.groupKey ?? "sin grupo"}
                    preview={pendingChange.preview}
                    saving={working}
                    onCancel={() => setPendingChange(null)}
                    onConfirm={confirmChange}
                />
            )}

            {student && pendingOperation && (
                <EnrollmentOperationModal
                    key={`${pendingOperation.row.enrollment_id}-${pendingOperation.operation}`}
                    operation={pendingOperation.operation}
                    studentName={studentFullName(student)}
                    placement={`${pendingOperation.row.academic_stage_description ?? pendingOperation.row.academic_stage_key ?? ""}${
                        pendingOperation.row.academic_group_key ? ` (${pendingOperation.row.academic_group_key})` : ""
                    }, ciclo ${yearValue}`}
                    courses={pendingOperation.courses}
                    saving={!!busy || working}
                    onCancel={() => setPendingOperation(null)}
                    onConfirm={confirmOperation}
                />
            )}
        </>
    );
}

// The student's withdrawals, reactivations and cancellations in the year
// (those of a cancelled enrollment too), newest first.
function EnrollmentEvents({ events }: { events: GroupEnrollmentEvent[] }) {
    return (
        <div className="border-base-300 mt-6 border-t pt-4">
            <h3 className="mb-2 font-semibold">Movimientos del ciclo</h3>
            <div className="overflow-x-auto">
                <table className="table-sm table">
                    <thead>
                        <tr>
                            <th>Movimiento</th>
                            <th>Fecha</th>
                            <th>Fecha efectiva</th>
                            <th>Motivo</th>
                            <th>Registró</th>
                        </tr>
                    </thead>
                    <tbody>
                        {events.map((event) => (
                            <tr key={event.id}>
                                <td className="whitespace-nowrap">
                                    <span
                                        className={`badge badge-sm badge-soft ${OPERATION_LABELS[event.operation].badge}`}>
                                        {OPERATION_LABELS[event.operation].label}
                                    </span>
                                    {event.source === "SYNC" && (
                                        <span className="text-base-content/50 ml-1 text-xs">(sistema escolar)</span>
                                    )}
                                </td>
                                <td>{formatDate(event.operation_date)}</td>
                                <td>{formatDate(event.effective_date)}</td>
                                <td className="min-w-48">
                                    {event.reason ?? <span className="text-base-content/40">—</span>}
                                    {event.notes && <div className="text-base-content/60 text-xs">{event.notes}</div>}
                                </td>
                                <td className="text-sm whitespace-nowrap">
                                    {event.created_by_name ?? event.created_by ?? "—"}
                                    <div className="text-base-content/50 text-xs">
                                        {new Date(event.created).toLocaleString("es-MX")}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
