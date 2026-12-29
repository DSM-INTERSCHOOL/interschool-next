"use client";

import { useState } from "react";

import { getApiErrorMessage } from "@/lib/apiError";
import {
    ATTEMPT_TYPE_OPTIONS,
    AttemptType,
    HistoryEntry,
    HistoryStatus,
    editHistoryEntry,
} from "@/services/academicHistory.service";

import { ErrorAlert, SelectField, TextField } from "../../components/FormFields";
import { STATUS_OPTIONS, numberOrNull, textOrNull } from "../lib";

interface EntryModalProps {
    entry: HistoryEntry;
    onSaved: () => void;
    onClose: () => void;
}

// Sets a subject's history row by hand (what the certificate shows): it
// stays so, whatever its attempts say, until it's given back to them.
export function EntryModal({ entry, onSaved, onClose }: EntryModalProps) {
    const [mark, setMark] = useState(entry.mark != null ? String(entry.mark) : "");
    const [status, setStatus] = useState<string>(entry.status ?? "");
    const [mode, setMode] = useState<string>(entry.approval_mode ?? "");
    const [yearId, setYearId] = useState(entry.academic_year_id ?? "");
    const [yearName, setYearName] = useState(entry.academic_year_name ?? "");
    const [obtainedDate, setObtainedDate] = useState(entry.obtained_date ?? "");
    const [certificateNote, setCertificateNote] = useState(entry.certificate_note ?? "");
    const [revalidationNumber, setRevalidationNumber] = useState(entry.revalidation_number ?? "");
    const [revalidationInstitution, setRevalidationInstitution] = useState(entry.revalidation_institution ?? "");
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const valid = reason.trim().length >= 3 && (mark.trim() === "" || numberOrNull(mark) != null);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            await editHistoryEntry(entry.id, {
                mark: numberOrNull(mark),
                ...(status ? { status: status as HistoryStatus } : {}),
                approval_mode: (mode || null) as AttemptType | null,
                academic_year_id: textOrNull(yearId),
                academic_year_name: textOrNull(yearName),
                obtained_date: obtainedDate || null,
                certificate_note: textOrNull(certificateNote),
                revalidation_number: textOrNull(revalidationNumber),
                revalidation_institution: textOrNull(revalidationInstitution),
                reason: reason.trim(),
            });
            onSaved();
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo guardar"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <dialog className="modal modal-open">
            <div className="modal-box max-w-3xl">
                <h3 className="text-lg font-medium">Fijar el renglón: {entry.subject_name ?? entry.subject_id}</h3>
                <p className="text-base-content/70 mt-2 text-sm">
                    Es lo que mostrará el certificado. Al fijarlo a mano, sus intentos ya no lo cambian hasta que lo
                    devuelvas a ellos.
                </p>
                <ErrorAlert message={error} />
                <div className="mt-2 grid grid-cols-1 gap-x-4 md:grid-cols-2">
                    <TextField label="Calificación" value={mark} onChange={setMark} inputMode="decimal" />
                    <SelectField
                        label="Estatus"
                        value={status}
                        options={STATUS_OPTIONS}
                        onChange={setStatus}
                        placeholder="Según la calificación"
                    />
                    <SelectField
                        label="Modo de aprobación"
                        value={mode}
                        options={ATTEMPT_TYPE_OPTIONS}
                        onChange={setMode}
                        placeholder="Sin modo"
                    />
                    <TextField label="Fecha de obtención" type="date" value={obtainedDate} onChange={setObtainedDate} />
                    <TextField label="Ciclo" value={yearId} onChange={setYearId} />
                    <TextField label="Nombre del ciclo" value={yearName} onChange={setYearName} />
                    <TextField label="Nota para el certificado" value={certificateNote} onChange={setCertificateNote} />
                    <div />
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
