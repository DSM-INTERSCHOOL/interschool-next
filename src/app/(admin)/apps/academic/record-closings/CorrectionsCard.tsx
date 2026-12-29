"use client";

import { useMemo, useState } from "react";

import { getApiErrorMessage } from "@/lib/apiError";
import { CorrectionReport, CorrectionValues, RecordIssue, applyRecordIssues } from "@/services/academicRecord.service";

import { ErrorAlert } from "../components/FormFields";

const shown = (values: CorrectionValues | null) =>
    values == null ? "—" : (values.display ?? values.mark ?? "—") + (values.passed === false ? " (reprobada)" : "");

const CHANGE_LABELS: Record<string, string> = {
    INSERT: "Nueva",
    UPDATE: "Cambia",
    DELETE: "Se quita",
};

// The changes captured in the grades after a closing that the record didn't
// take (their term or the student's year is closed): selected and applied
// (a correction, with its reason) they reach the record, the row stays
// closed and the student's academic history is consolidated again. A term
// still open takes its changes by itself; these are the closed ones.
export function CorrectionsCard({ issues, onApplied }: { issues: RecordIssue[]; onApplied: () => void }) {
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [preview, setPreview] = useState<CorrectionReport | null>(null);
    const [reason, setReason] = useState("");
    const [running, setRunning] = useState<"preview" | "apply" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const ids = useMemo(() => issues.map((issue) => issue.id), [issues]);
    const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));

    const toggle = (id: number) =>
        setSelected((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const review = async () => {
        try {
            setRunning("preview");
            setError(null);
            setMessage(null);
            setReason("");
            setPreview(await applyRecordIssues([...selected], null, true));
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudieron revisar los cambios"));
        } finally {
            setRunning(null);
        }
    };

    const apply = async () => {
        try {
            setRunning("apply");
            setError(null);
            const result = await applyRecordIssues([...selected], reason.trim(), false);
            const history = Object.values(result.history);
            const historyError = history.find((h) => h.error)?.error;
            const students = history.reduce((total, h) => total + (h.students ?? 0), 0);
            setMessage(
                `${result.rows_applied} calificaciones corregidas` +
                    (students ? `; historial académico actualizado de ${students} alumnos` : ""),
            );
            if (historyError) setError(historyError);
            setPreview(null);
            setSelected(new Set());
            onApplied();
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudieron aplicar las correcciones"));
        } finally {
            setRunning(null);
        }
    };

    if (issues.length === 0 && !message) return null;
    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="font-medium">Cambios después del cierre</h3>
                        <p className="text-base-content/70 text-sm">
                            Calificaciones capturadas después de cerrar su periodo o el ciclo del alumno. No entran
                            solas: elige las que son correcciones y aplícalas con su motivo. El registro sigue cerrado y
                            el historial académico del alumno se actualiza.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={selected.size === 0 || running !== null}
                        onClick={review}>
                        {running === "preview" ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : (
                            <span className="iconify lucide--check-check size-4"></span>
                        )}
                        Aplicar seleccionadas ({selected.size})
                    </button>
                </div>
                <ErrorAlert message={error} />
                {message && (
                    <div className="alert alert-success">
                        <span className="iconify lucide--check-circle size-5"></span>
                        <div>{message}</div>
                    </div>
                )}
                {issues.length > 0 && (
                    <div className="border-base-300 rounded-box max-h-96 overflow-auto border">
                        <table className="table-sm table">
                            <thead className="bg-base-200 sticky top-0">
                                <tr>
                                    <th>
                                        <input
                                            type="checkbox"
                                            className="checkbox checkbox-sm"
                                            checked={allSelected}
                                            onChange={() => setSelected(allSelected ? new Set() : new Set(ids))}
                                        />
                                    </th>
                                    <th>Alumno</th>
                                    <th>Materia (curso)</th>
                                    <th>Periodo</th>
                                    <th>Cambio</th>
                                    <th>Desde</th>
                                </tr>
                            </thead>
                            <tbody>
                                {issues.map((issue) => (
                                    <tr
                                        key={issue.id}
                                        className="hover cursor-pointer"
                                        onClick={() => toggle(issue.id)}>
                                        <td>
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-sm"
                                                checked={selected.has(issue.id)}
                                                onChange={() => toggle(issue.id)}
                                                onClick={(e) => e.stopPropagation()}
                                            />
                                        </td>
                                        <td className="font-mono text-xs">{issue.person_id}</td>
                                        <td className="text-xs">{issue.course_id}</td>
                                        <td>{issue.term_id}</td>
                                        <td className="text-xs">
                                            {CHANGE_LABELS[issue.detail?.change ?? ""] ?? issue.detail?.change}
                                        </td>
                                        <td className="text-xs">{new Date(issue.created).toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {preview && (
                <dialog className="modal modal-open">
                    <div className="modal-box max-w-4xl">
                        <h3 className="text-lg font-medium">Aplicar correcciones</h3>
                        <p className="text-base-content/70 mt-2 text-sm">
                            Se escribe en el registro lo que hoy tienen las calificaciones. Revisa los valores y anota
                            el motivo (queda en la bitácora de cada calificación).
                        </p>
                        <div className="border-base-300 rounded-box mt-3 max-h-80 overflow-auto border">
                            <table className="table-sm table">
                                <thead className="bg-base-200 sticky top-0">
                                    <tr>
                                        <th>Alumno</th>
                                        <th>Materia</th>
                                        <th>Periodo</th>
                                        <th>En el registro</th>
                                        <th>En las calificaciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {preview.changes.map((change) => (
                                        <tr key={change.issue_id}>
                                            <td className="font-mono text-xs">{change.person_id}</td>
                                            <td className="text-xs">{change.subject_name ?? change.course_id}</td>
                                            <td>{change.term_name ?? change.term_id}</td>
                                            <td>{shown(change.before)}</td>
                                            <td className="font-medium">{shown(change.after)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <textarea
                            className="textarea textarea-bordered mt-4 w-full"
                            placeholder="Motivo de la corrección"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                        <div className="modal-action">
                            <button type="button" className="btn btn-ghost" onClick={() => setPreview(null)}>
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={reason.trim().length < 3 || running !== null}
                                onClick={apply}>
                                {running === "apply" && <span className="loading loading-spinner loading-sm"></span>}
                                Aplicar
                            </button>
                        </div>
                    </div>
                    <div className="modal-backdrop" onClick={() => setPreview(null)}></div>
                </dialog>
            )}
        </div>
    );
}
