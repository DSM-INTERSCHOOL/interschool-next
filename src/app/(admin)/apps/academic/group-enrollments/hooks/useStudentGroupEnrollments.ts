import { useCallback, useEffect, useState } from "react";

import { CoreStudentResult, GroupStudent } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    EnrollmentOperation,
    EnrollmentOperationInput,
    EnrollmentOperationResult,
    GroupEnrollmentEvent,
    GroupEnrollmentUpsert,
    applyEnrollmentOperation,
    getEnrollmentEvents,
    getStudentGroupEnrollments,
    upsertGroupEnrollment,
} from "@/services/group-student.service";

import { YearOption } from "../../hooks/useCoreGroups";

// The enrollments shown: the active ones and the withdrawn (bajas), which
// can be reactivated or cancelled.
export const WITHDRAWN = "BAJA";
const SHOWN_STATUSES = ["ACTIVA", WITHDRAWN];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// What an operation did, for the message.
const operationMessage = (operation: EnrollmentOperation, result: EnrollmentOperationResult, stage: string) => {
    const grades = result.courses.reduce((total, course) => total + course.grades, 0);
    const courses = plural(result.courses.length, "materia", "materias");
    switch (operation) {
        case "BAJA":
            return `Se dio de baja la inscripción en ${stage}: salió de ${courses}; ${plural(grades, "calificación se conserva", "calificaciones se conservan")} para una reactivación`;
        case "REACTIVACION":
            return `Se reactivó la inscripción en ${stage}: regresó a ${courses} con ${plural(grades, "calificación", "calificaciones")}`;
        case "CANCELACION":
            return `Se canceló la inscripción en ${stage}: ${plural(result.grades_deleted ?? 0, "calificación eliminada", "calificaciones eliminadas")}`;
    }
};

// What the form produces. Only the stage is required: an enrollment without
// grade and/or group is a partial one.
export interface PlacementInput {
    campusId: number;
    stageId: number;
    programId: number | null;
    modalityId: number | null;
    programYearId: number | null;
    groupId: number | null; // core id of the group record
    shift: string | null;
    enrollmentDate: string | null; // YYYY-MM-DD
}

// A student's group enrollments in an academic year (core; one per stage),
// the withdrawn included, with their operations (bajas, reactivations,
// cancellations), and actions to create or update one and to withdraw,
// reactivate or cancel it.
export const useStudentGroupEnrollments = (year: YearOption | null, student: CoreStudentResult | null) => {
    const [rows, setRows] = useState<GroupStudent[]>([]);
    const [events, setEvents] = useState<GroupEnrollmentEvent[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const coreYearId = year?.id;
    const personId = student?.id;

    const load = useCallback(async () => {
        if (coreYearId == null || personId == null) return;
        try {
            setLoading(true);
            setError(null);
            const [found, foundEvents] = await Promise.all([
                getStudentGroupEnrollments({ academicYearId: coreYearId, personId, statuses: SHOWN_STATUSES }),
                getEnrollmentEvents({ academicYearId: coreYearId, personId }),
            ]);
            setRows(found);
            setEvents(foundEvents);
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cargar las inscripciones del alumno"));
        } finally {
            setLoading(false);
        }
    }, [coreYearId, personId]);

    useEffect(() => {
        setRows([]);
        setEvents([]);
        setMessage(null);
        setActionError(null);
        load();
    }, [load]);

    // Runs a write and reloads before showing the result. Returns whether it
    // succeeded.
    const run = async (label: string, action: () => Promise<string>) => {
        setBusy(label);
        setActionError(null);
        setMessage(null);
        let result: string | null = null;
        try {
            result = await action();
        } catch (err) {
            setActionError(getApiErrorMessage(err, "Error al guardar la inscripción"));
        }
        await load();
        setMessage(result);
        setBusy(null);
        return result != null;
    };

    // Creates the enrollment, or replaces the one the student has in the
    // stage (the core keeps one per person, campus, year and stage).
    const save = (input: PlacementInput, current: GroupStudent | null) =>
        run("Guardando...", async () => {
            if (!year || !student) throw new Error("Selecciona ciclo y alumno");
            const payload: GroupEnrollmentUpsert = {
                campus_id: input.campusId,
                person_id: student.id,
                academic_year_id: year.id,
                academic_stage_id: input.stageId,
                academic_program_id: input.programId,
                academic_modality_id: input.modalityId,
                program_year_id: input.programYearId,
                academic_group_id: input.groupId,
                shift: input.shift,
                status: "ACTIVA",
                enrollment_type: "STUDENT",
                enrollment_date: input.enrollmentDate,
                curriculum_id: current?.curriculum_id ?? null,
            };
            await upsertGroupEnrollment(payload);
            const partial = !input.programYearId || !input.groupId;
            return `${current ? "Se actualizó" : "Se registró"} la inscripción${partial ? " (parcial)" : ""}`;
        });

    // Withdraws (BAJA), reactivates or cancels the enrollment: core tells
    // course-graph (the student's courses and grades) in the same operation.
    const operate = (row: GroupStudent, operation: EnrollmentOperation, input: EnrollmentOperationInput) =>
        run(
            operation === "BAJA"
                ? "Dando de baja..."
                : operation === "REACTIVACION"
                  ? "Reactivando..."
                  : "Cancelando...",
            async () => {
                if (!row.enrollment_id) throw new Error("La inscripción no tiene id");
                const result = await applyEnrollmentOperation(row.enrollment_id, operation, input);
                return operationMessage(
                    operation,
                    result,
                    row.academic_stage_description ?? row.academic_stage_key ?? "el nivel",
                );
            },
        );

    return { rows, events, loading, error, busy, actionError, message, save, operate };
};
