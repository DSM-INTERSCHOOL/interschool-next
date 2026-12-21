"use client";

import { useEffect, useMemo, useState } from "react";

import { IAcademicGroup } from "@/interfaces/IAcademicGroup";
import { GroupStudent } from "@/interfaces/IEnrollment";
import { getGroupStudents } from "@/services/group-student.service";

import { SelectField, TextField } from "../../components/FormFields";
import { inCampus } from "../../hooks/useCampuses";
import { groupLabel } from "../../hooks/useCoreGroups";
import { gradeAsks as gradeAsksFor, gradeLabel, isGradeOf } from "../../lib/grades";
import { PlacementCatalog } from "../hooks/usePlacementCatalog";
import { PlacementInput } from "../hooks/useStudentGroupEnrollments";

interface GroupEnrollmentFormProps {
    catalog: PlacementCatalog;
    allGroups: IAcademicGroup[];
    yearId: number; // core academic year
    current: GroupStudent | null; // null: new enrollment
    existing: GroupStudent[]; // the student's enrollments in the year
    saving: boolean;
    onCancel: () => void;
    onSave: (input: PlacementInput) => void;
}

const SHIFT_OPTIONS = [
    { value: "MAT", label: "Matutino" },
    { value: "VES", label: "Vespertino" },
];

// The catalog writes shifts several ways (MAT, M, VESP, V, ...).
const normalizeShift = (shift: string | null | undefined) => {
    const value = shift?.trim().toUpperCase() ?? "";
    if (value.startsWith("M")) return "MAT";
    if (value.startsWith("V")) return "VES";
    return null;
};

const today = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const idText = (id: number | null | undefined) => (id != null ? String(id) : "");
const toId = (value: string) => (value ? Number(value) : null);
const stageOf = (group: IAcademicGroup) => group.academic_stage_id ?? group.program_year?.academic_stage_id;

interface FormState {
    campusId: string;
    stageId: string;
    programId: string;
    modalityId: string;
    programYearId: string;
    groupId: string;
    shift: string;
    enrollmentDate: string;
}

// The fields below a changed one are cleared, as each narrows the next.
const CLEARS: Partial<Record<keyof FormState, (keyof FormState)[]>> = {
    campusId: ["stageId", "programId", "modalityId", "programYearId", "groupId"],
    stageId: ["programId", "modalityId", "programYearId", "groupId"],
    programId: ["modalityId", "programYearId", "groupId"],
    modalityId: ["programYearId", "groupId"],
    programYearId: ["groupId"],
};

// Placement of a group enrollment: stage (required), then program, modality,
// grade and group, all optional; an enrollment without grade and/or group is
// a partial one. The grades offered are those of exactly what is chosen: the
// stage's without program, the program's without modality, the modality's;
// when there are none, the next choice is asked first. Picking a group
// fills in its grade, program, modality and shift. The stage can't change on
// edit (it is part of the core's key).
// Groups are picked by record: the catalog has several groups with the same
// key, each its own record, so the options tell them apart by grade, shift
// and the students they have in the year.
export function GroupEnrollmentForm({
    catalog,
    allGroups,
    yearId,
    current,
    existing,
    saving,
    onCancel,
    onSave,
}: GroupEnrollmentFormProps) {
    const { stages, programs, modalities, programYears, campuses } = catalog;
    // (the grade says its program and modality when the enrollment doesn't)
    const currentYear = programYears.find((year) => year.id === current?.program_year_id);
    const [form, setForm] = useState<FormState>(() => ({
        campusId: idText(current?.campus_id ?? (campuses.length === 1 ? campuses[0].id : null)),
        stageId: idText(current?.academic_stage_id),
        programId: idText(current?.academic_program_id ?? currentYear?.academic_program_id),
        modalityId: idText(current?.academic_modality_id ?? currentYear?.academic_modality_id),
        programYearId: idText(current?.program_year_id),
        groupId: idText(current?.academic_group_id),
        shift: normalizeShift(current?.shift) ?? current?.shift ?? "",
        enrollmentDate: current?.enrollment_date?.slice(0, 10) ?? today(),
    }));

    const stageId = toId(form.stageId);
    const programId = toId(form.programId);
    const modalityId = toId(form.modalityId);
    const programYearId = toId(form.programYearId);

    // The campus first: the stages, programs, modalities, grades and groups
    // in it (none chosen yet, with several: nothing offered).
    const campus = campuses.length === 0 ? undefined : form.campusId;
    const stageOptions = stages
        .filter((stage) => inCampus(stage.campus_ids, campus))
        .map((stage) => ({ value: String(stage.id), label: stage.description }));
    const programOptions = useMemo(
        () =>
            programs
                .filter((program) => program.academic_stage_id === stageId && inCampus(program.campus_ids, campus))
                .map((program) => ({
                    value: String(program.id),
                    label: program.description || program.academic_program_key,
                })),
        [programs, stageId, campus],
    );
    const modalityOptions = useMemo(
        () =>
            programId == null
                ? []
                : modalities
                      .filter(
                          (modality) =>
                              modality.academic_program_id === programId && inCampus(modality.campus_ids, campus),
                      )
                      .map((modality) => ({
                          value: String(modality.id),
                          label: modality.description || modality.academic_modality_key,
                      })),
        [modalities, programId, campus],
    );
    const programYearOptions = useMemo(
        () =>
            programYears
                .filter(
                    (year) =>
                        year.academic_stage_id === stageId &&
                        inCampus(year.campus_ids, campus) &&
                        isGradeOf(year, programId, modalityId),
                )
                .sort((a, b) => a.program_year_key.localeCompare(b.program_year_key, "es", { numeric: true }))
                .map((year) => ({ value: String(year.id), label: gradeLabel(year) })),
        [programYears, stageId, programId, modalityId, campus],
    );
    // No grades for what is chosen: the next choice first.
    const gradeAsks = gradeAsksFor(
        stageId != null,
        programYearOptions.length,
        { chosen: programId != null, options: programOptions.length },
        { chosen: modalityId != null, options: modalityOptions.length },
    );
    const stageGroups = useMemo(
        () => allGroups.filter((group) => stageOf(group) === stageId && inCampus(group.campus_ids, campus)),
        [allGroups, stageId, campus],
    );

    // Students each group of the stage has in the year.
    const [studentCounts, setStudentCounts] = useState<Map<number, number>>(new Map());
    useEffect(() => {
        if (stageGroups.length === 0) return setStudentCounts(new Map());
        let cancelled = false;
        getGroupStudents({ academicYearId: yearId, groupIds: stageGroups.map((group) => group.id) })
            .then((rows) => {
                const counts = new Map<number, number>();
                rows.forEach((row) => {
                    if (row.academic_group_id != null)
                        counts.set(row.academic_group_id, (counts.get(row.academic_group_id) ?? 0) + 1);
                });
                if (!cancelled) setStudentCounts(counts);
            })
            .catch(() => !cancelled && setStudentCounts(new Map()));
        return () => {
            cancelled = true;
        };
    }, [stageGroups, yearId]);

    const groupOptions = useMemo(() => {
        // the grade with its program and modality keys: the same grade key is
        // in several programs
        const gradeOf = (group: IAcademicGroup) => {
            const year = programYears.find((option) => option.id === group.program_year_id);
            if (!year) return null;
            const program = programs.find((option) => option.id === year.academic_program_id);
            const modality = modalities.find((option) => option.id === year.academic_modality_id);
            return [program?.academic_program_key, modality?.academic_modality_key, gradeLabel(year)]
                .filter(Boolean)
                .join(" ");
        };
        const shiftOf = (group: IAcademicGroup) =>
            SHIFT_OPTIONS.find((option) => option.value === normalizeShift(group.school_shift))?.label;
        return stageGroups
            .filter(
                (group) =>
                    (programYearId == null || group.program_year_id === programYearId) &&
                    (programId == null || group.program_year?.academic_program_id === programId) &&
                    (modalityId == null || group.program_year?.academic_modality_id === modalityId),
            )
            .sort(
                (a, b) =>
                    a.academic_group_key.localeCompare(b.academic_group_key, "es", { numeric: true }) ||
                    (studentCounts.get(b.id) ?? 0) - (studentCounts.get(a.id) ?? 0),
            )
            .map((group) => {
                const count = studentCounts.get(group.id) ?? 0;
                const details = [
                    gradeOf(group),
                    shiftOf(group),
                    count === 1 ? "1 alumno en el ciclo" : `${count} alumnos en el ciclo`,
                ].filter(Boolean);
                return { value: String(group.id), label: `${groupLabel(group)} · ${details.join(" · ")}` };
            });
    }, [stageGroups, programYears, programs, modalities, studentCounts, programYearId, programId, modalityId]);

    const set = (field: keyof FormState, value: string) =>
        setForm((prev) => {
            const next = { ...prev, [field]: value };
            (CLEARS[field] ?? []).forEach((dependent) => (next[dependent] = ""));
            if (field === "stageId") {
                // A stage with a single program: select it.
                const stagePrograms = programs.filter((program) => program.academic_stage_id === toId(value));
                if (stagePrograms.length === 1) next.programId = String(stagePrograms[0].id);
            }
            if (field === "groupId" && value) {
                // The group sets its grade, program, modality and shift.
                const group = allGroups.find((candidate) => candidate.id === toId(value));
                if (group) {
                    next.programYearId = idText(group.program_year_id);
                    next.programId = idText(group.program_year?.academic_program_id ?? toId(prev.programId));
                    next.modalityId = idText(group.program_year?.academic_modality_id ?? toId(prev.modalityId));
                    const shift = normalizeShift(group.school_shift);
                    if (shift) next.shift = shift;
                }
            }
            return next;
        });

    // Creating in a stage where the student already has an enrollment
    // replaces it.
    const replaces = !current && existing.find((row) => row.academic_stage_id === stageId);
    // a withdrawn one (baja) isn't replaced: it's reactivated, in its group
    const withdrawn = !!replaces && replaces.enrollment_status === "BAJA";
    const partial = stageId != null && (programYearId == null || !form.groupId);
    // (with a single campus it's that one)
    const needsCampus = campuses.length !== 1 || !form.campusId;
    const canSave = stageId != null && !!form.campusId && !saving && !withdrawn;

    const submit = () => {
        if (!canSave || stageId == null) return;
        onSave({
            campusId: Number(form.campusId),
            stageId,
            programId,
            modalityId,
            programYearId,
            groupId: toId(form.groupId),
            shift: form.shift || null,
            enrollmentDate: form.enrollmentDate || null,
        });
    };

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <h2 className="text-lg font-semibold">{current ? "Editar inscripción" : "Nueva inscripción"}</h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {needsCampus && (
                        <SelectField
                            label="Plantel *"
                            value={form.campusId}
                            options={campuses.map((option) => ({ value: String(option.id), label: option.name }))}
                            onChange={(value) => set("campusId", value)}
                            placeholder="Selecciona el plantel"
                            disabled={saving || !!current}
                        />
                    )}
                    <SelectField
                        label="Nivel *"
                        value={form.stageId}
                        options={stageOptions}
                        onChange={(value) => set("stageId", value)}
                        placeholder={campus === "" ? "Elige primero el plantel" : "Selecciona un nivel"}
                        disabled={saving || !!current}
                        hint={current ? "Para cambiar de nivel, da de baja y crea otra inscripción." : undefined}
                    />
                    {/* program and grade: only when the stage has them */}
                    {(stageId == null || programOptions.length > 0) && (
                        <SelectField
                            label="Programa"
                            value={form.programId}
                            options={programOptions}
                            onChange={(value) => set("programId", value)}
                            placeholder="Sin programa"
                            disabled={saving || stageId == null}
                        />
                    )}
                    {modalityOptions.length > 0 && (
                        <SelectField
                            label="Modalidad"
                            value={form.modalityId}
                            options={modalityOptions}
                            onChange={(value) => set("modalityId", value)}
                            placeholder="Sin modalidad"
                            disabled={saving}
                        />
                    )}
                    {(stageId == null || programYearOptions.length > 0 || !!gradeAsks) && (
                        <SelectField
                            label="Grado"
                            value={form.programYearId}
                            options={programYearOptions}
                            onChange={(value) => set("programYearId", value)}
                            placeholder={gradeAsks ?? "Sin grado"}
                            disabled={saving || stageId == null || !!gradeAsks}
                        />
                    )}
                    <SelectField
                        label="Grupo"
                        value={form.groupId}
                        options={groupOptions}
                        onChange={(value) => set("groupId", value)}
                        placeholder="Sin grupo"
                        disabled={saving || stageId == null}
                    />
                    <SelectField
                        label="Turno"
                        value={form.shift}
                        options={SHIFT_OPTIONS}
                        onChange={(value) => set("shift", value)}
                        placeholder="Sin turno"
                        disabled={saving}
                    />
                    <TextField
                        label="Fecha de inscripción"
                        type="date"
                        value={form.enrollmentDate}
                        onChange={(value) => set("enrollmentDate", value)}
                        disabled={saving}
                    />
                </div>

                {partial && (
                    <p className="text-info mt-2 text-sm">
                        Inscripción parcial: sin {programYearId == null && !form.groupId ? "grado ni grupo" : "grupo"}.
                        Se puede completar después.
                    </p>
                )}
                {withdrawn ? (
                    <p className="text-warning mt-2 text-sm">
                        El alumno tiene una baja en este nivel en el ciclo
                        {replaces.academic_group_key ? ` (${replaces.academic_group_key})` : ""}: reactívala desde su
                        inscripción.
                    </p>
                ) : (
                    replaces && (
                        <p className="text-warning mt-2 text-sm">
                            El alumno ya tiene una inscripción en este nivel en el ciclo
                            {replaces.academic_group_key ? ` (${replaces.academic_group_key})` : ""}: se reemplaza.
                        </p>
                    )
                )}

                <div className="mt-4 flex justify-end gap-2">
                    <button className="btn btn-ghost" onClick={onCancel} disabled={saving}>
                        Cancelar
                    </button>
                    <button className="btn btn-primary" onClick={submit} disabled={!canSave}>
                        {saving ? <span className="loading loading-spinner loading-sm"></span> : "Guardar"}
                    </button>
                </div>
            </div>
        </div>
    );
}
