import { useCallback, useEffect, useState } from "react";

import { CoreStudentResult, GroupStudent } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    GroupEnrollmentUpsert,
    getStudentGroupEnrollments,
    upsertGroupEnrollment,
} from "@/services/group-student.service";

import { YearOption } from "../../hooks/useCoreGroups";

// Status the core treats as "delete" in an upsert (anything but ACTIVA).
const DROP_STATUS = "BAJA";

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
// with actions to create or update one and to drop it.
export const useStudentGroupEnrollments = (year: YearOption | null, student: CoreStudentResult | null) => {
    const [rows, setRows] = useState<GroupStudent[]>([]);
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
            setRows(await getStudentGroupEnrollments({ academicYearId: coreYearId, personId }));
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cargar las inscripciones del alumno"));
        } finally {
            setLoading(false);
        }
    }, [coreYearId, personId]);

    useEffect(() => {
        setRows([]);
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

    // Drops the enrollment (the core deletes it).
    const drop = (row: GroupStudent) =>
        run("Dando de baja...", async () => {
            await upsertGroupEnrollment({
                campus_id: row.campus_id,
                person_id: row.person_id,
                academic_year_id: row.academic_year_id,
                academic_stage_id: row.academic_stage_id,
                academic_program_id: row.academic_program_id,
                academic_modality_id: row.academic_modality_id,
                program_year_id: row.program_year_id,
                academic_group_id: row.academic_group_id,
                shift: row.shift ?? null,
                status: DROP_STATUS,
                enrollment_type: "STUDENT",
                enrollment_date: row.enrollment_date ? row.enrollment_date.slice(0, 10) : null,
            });
            return `Se dio de baja la inscripción en ${row.academic_stage_description ?? row.academic_stage_key ?? "el nivel"}`;
        });

    return { rows, loading, error, busy, actionError, message, save, drop };
};
