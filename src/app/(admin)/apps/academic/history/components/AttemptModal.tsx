"use client";

import { useEffect, useMemo, useState } from "react";

import { CurriculumRead } from "@/interfaces/ICurriculum";
import { CurriculumSubjectRead } from "@/interfaces/ICurriculumSubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import {
    ATTEMPT_TYPE_OPTIONS,
    AttemptType,
    HistoryAttempt,
    HistoryStatus,
    addAttempt,
    editAttempt,
} from "@/services/academicHistory.service";
import { getAllCurriculums } from "@/services/curriculum.service";
import { getAllCurriculumSubjects } from "@/services/curriculumSubject.service";

import { ErrorAlert, SelectField, TextField } from "../../components/FormFields";
import { STATUS_OPTIONS, numberOrNull, textOrNull } from "../lib";

interface AttemptModalProps {
    personId: string;
    // the attempt to edit; none: a new one, by hand
    attempt?: HistoryAttempt | null;
    // the cycles the school has (keys), offered for a new attempt
    years: { value: string; label: string }[];
    onSaved: () => void;
    onClose: () => void;
}

// A subject of the curriculum and its sub-subjects, flattened (the
// history keeps the curriculum's subjects, so the top ones are offered).
const topSubjects = (subjects: CurriculumSubjectRead[]) =>
    subjects
        .filter((subject) => subject.is_root !== false)
        .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0) || a.subject_name.localeCompare(b.subject_name, "es"));

// Captures an attempt by hand (a subject the student studied elsewhere, a
// revalidation, an extraordinary not captured in the grades) or corrects
// one. Every change asks a reason (the history's log).
export function AttemptModal({ personId, attempt, years, onSaved, onClose }: AttemptModalProps) {
    const editing = !!attempt;
    const [curriculums, setCurriculums] = useState<CurriculumRead[]>([]);
    const [subjects, setSubjects] = useState<CurriculumSubjectRead[]>([]);
    const [curriculumId, setCurriculumId] = useState("");
    const [subjectId, setSubjectId] = useState("");
    const [attemptType, setAttemptType] = useState<AttemptType>("REVALIDACION");
    const [yearId, setYearId] = useState("");
    const [yearName, setYearName] = useState("");
    const [mark, setMark] = useState(attempt?.mark != null ? String(attempt.mark) : "");
    const [status, setStatus] = useState<string>(attempt?.status ?? "");
    const [obtainedDate, setObtainedDate] = useState(attempt?.obtained_date ?? "");
    const [revalidationNumber, setRevalidationNumber] = useState(attempt?.revalidation_number ?? "");
    const [revalidationInstitution, setRevalidationInstitution] = useState(attempt?.revalidation_institution ?? "");
    const [certificateNote, setCertificateNote] = useState(attempt?.certificate_note ?? "");
    const [note, setNote] = useState(attempt?.note ?? "");
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const schoolId = getOrgConfig().schoolId;

    useEffect(() => {
        if (editing) return;
        getAllCurriculums({ schoolId })
            .then(setCurriculums)
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar los planes de estudio")));
    }, [editing, schoolId]);

    useEffect(() => {
        setSubjects([]);
        setSubjectId("");
        if (editing || !curriculumId) return;
        getAllCurriculumSubjects({ schoolId, curriculumId })
            .then((found) => setSubjects(topSubjects(found)))
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar las materias del plan")));
    }, [editing, schoolId, curriculumId]);

    const curriculumOptions = useMemo(
        () =>
            curriculums.map((c) => ({
                value: c.curriculum_id,
                label: `${c.curriculum_name} (${c.curriculum_id})`,
            })),
        [curriculums],
    );
    const subjectOptions = useMemo(
        () =>
            subjects.map((s) => ({
                value: s.subject_id,
                label: `${s.subject_name} (${s.subject_id})`,
            })),
        [subjects],
    );

    const revalidation =
        (editing ? attempt?.attempt_type : attemptType) === "REVALIDACION" ||
        (editing ? attempt?.attempt_type : attemptType) === "EQUIVALENCIA";

    const valid =
        reason.trim().length >= 3 &&
        (editing || (!!curriculumId && !!subjectId && !!yearId.trim())) &&
        (mark.trim() === "" || numberOrNull(mark) != null);

    const save = async () => {
        setSaving(true);
        setError(null);
        const values = {
            mark: numberOrNull(mark),
            status: (status || null) as HistoryStatus | null,
            obtained_date: obtainedDate || null,
            revalidation_number: textOrNull(revalidationNumber),
            revalidation_institution: textOrNull(revalidationInstitution),
            certificate_note: textOrNull(certificateNote),
            note: textOrNull(note),
        };
        try {
            if (attempt) {
                // the status follows the grade when it isn't chosen
                const { status: chosen, ...rest } = values;
                await editAttempt(attempt.id, {
                    ...rest,
                    ...(chosen ? { status: chosen } : {}),
                    reason: reason.trim(),
                });
            } else {
                const curriculum = curriculums.find((c) => c.curriculum_id === curriculumId);
                const subject = subjects.find((s) => s.subject_id === subjectId);
                await addAttempt(personId, {
                    ...values,
                    curriculum_id: curriculumId,
                    subject_id: subjectId,
                    academic_year_id: yearId.trim(),
                    academic_year_name: textOrNull(yearName),
                    attempt_type: attemptType,
                    curriculum_name: curriculum?.curriculum_name ?? null,
                    curriculum_official_key: curriculum?.official_number_key ?? null,
                    subject_name: subject?.subject_name ?? null,
                    official_subject_id: subject?.official_id ?? null,
                    official_subject_name: subject?.official_name ?? null,
                    credits: subject?.credits ?? null,
                    total_hours: subject?.total_hours ?? null,
                    reason: reason.trim(),
                });
            }
            onSaved();
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo guardar el intento"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <dialog className="modal modal-open">
            <div className="modal-box max-w-3xl">
                <h3 className="text-lg font-medium">
                    {editing
                        ? `Corregir intento: ${attempt?.subject_name ?? attempt?.subject_id}`
                        : "Capturar un intento a mano"}
                </h3>
                {editing && attempt?.source === "CONSOLIDACION" && (
                    <p className="text-base-content/70 mt-2 text-sm">
                        Este intento viene de las calificaciones. Al corregirlo, la consolidación ya no lo cambia; si
                        después difiere de las calificaciones lo verás en las diferencias.
                    </p>
                )}
                <ErrorAlert message={error} />
                <div className="mt-2 grid grid-cols-1 gap-x-4 md:grid-cols-2">
                    {!editing && (
                        <>
                            <SelectField
                                label="Plan de estudios"
                                value={curriculumId}
                                options={curriculumOptions}
                                onChange={setCurriculumId}
                                placeholder="Selecciona un plan"
                            />
                            <SelectField
                                label="Materia"
                                value={subjectId}
                                options={subjectOptions}
                                onChange={setSubjectId}
                                placeholder={curriculumId ? "Selecciona una materia" : "Primero el plan"}
                                disabled={!curriculumId}
                            />
                            <SelectField
                                label="Tipo"
                                value={attemptType}
                                options={ATTEMPT_TYPE_OPTIONS}
                                onChange={(value) => setAttemptType((value || "REVALIDACION") as AttemptType)}
                                placeholder="Selecciona el tipo"
                            />
                            <div className="grid grid-cols-2 gap-x-4">
                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text">Ciclo</span>
                                    </label>
                                    <input
                                        className="input input-bordered w-full"
                                        list="history-years"
                                        value={yearId}
                                        onChange={(e) => setYearId(e.target.value)}
                                        placeholder="2024"
                                    />
                                    <datalist id="history-years">
                                        {years.map((year) => (
                                            <option key={year.value} value={year.value}>
                                                {year.label}
                                            </option>
                                        ))}
                                    </datalist>
                                </div>
                                <TextField
                                    label="Nombre del ciclo"
                                    value={yearName}
                                    onChange={setYearName}
                                    placeholder="Opcional"
                                />
                            </div>
                        </>
                    )}
                    <TextField
                        label="Calificación"
                        value={mark}
                        onChange={setMark}
                        inputMode="decimal"
                        placeholder="8.5"
                    />
                    <SelectField
                        label="Estatus"
                        value={status}
                        options={STATUS_OPTIONS}
                        onChange={setStatus}
                        placeholder="Según la calificación"
                        hint="Si no lo eliges, se calcula con la mínima aprobatoria de la materia."
                    />
                    <TextField label="Fecha de obtención" type="date" value={obtainedDate} onChange={setObtainedDate} />
                    <TextField
                        label="Nota para el certificado"
                        value={certificateNote}
                        onChange={setCertificateNote}
                        placeholder="Opcional"
                    />
                    {revalidation && (
                        <>
                            <TextField
                                label="Número de revalidación o equivalencia"
                                value={revalidationNumber}
                                onChange={setRevalidationNumber}
                            />
                            <TextField
                                label="Institución de procedencia"
                                value={revalidationInstitution}
                                onChange={setRevalidationInstitution}
                            />
                        </>
                    )}
                    <TextField label="Observación" value={note} onChange={setNote} placeholder="Opcional" />
                </div>
                <textarea
                    className="textarea textarea-bordered mt-4 w-full"
                    placeholder="Motivo del cambio (queda en la bitácora)"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                />
                <div className="modal-action">
                    <button type="button" className="btn btn-ghost" onClick={onClose}>
                        Cancelar
                    </button>
                    <button type="button" className="btn btn-primary" disabled={!valid || saving} onClick={save}>
                        {saving && <span className="loading loading-spinner loading-sm"></span>}
                        Guardar
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={onClose}></div>
        </dialog>
    );
}
