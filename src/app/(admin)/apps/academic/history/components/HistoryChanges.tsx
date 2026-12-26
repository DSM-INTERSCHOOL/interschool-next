"use client";

import { useState } from "react";

import { HistoryChange } from "@/services/academicHistory.service";

import { formatDateTime } from "../lib";

const CHANGE_LABELS: Record<HistoryChange["change"], string> = {
    INSERT: "Alta",
    UPDATE: "Cambio",
    DELETE: "Baja",
    VOID: "Anulado",
    RESTORE: "Devuelto a las calificaciones",
    RECALCULATE: "Devuelto a sus intentos",
};

const FIELD_LABELS: Record<string, string> = {
    mark: "calificación",
    display: "calificación mostrada",
    status: "estatus",
    approval_mode: "modo",
    attempt_type: "tipo",
    obtained_date: "fecha",
    academic_year_id: "ciclo",
    certificate_note: "nota de certificado",
    revalidation_number: "revalidación",
    revalidation_institution: "institución",
    voided: "anulado",
    edited: "editado",
    attempts: "intentos",
    attempt_id: "intento",
};

const describe = (values: Record<string, unknown> | null) =>
    values
        ? Object.entries(values)
              .filter(([key]) => key in FIELD_LABELS)
              .map(([key, value]) => `${FIELD_LABELS[key]}: ${value === null || value === "" ? "—" : String(value)}`)
              .join(", ")
        : "";

// The student's history log: every change, who, when and why. subjectNames:
// "ATTEMPT:id" / "HISTORY:id" -> the subject's name.
export function HistoryChanges({
    changes,
    subjectNames,
}: {
    changes: HistoryChange[];
    subjectNames: Map<string, string>;
}) {
    const [open, setOpen] = useState(false);
    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <div className="flex items-center justify-between">
                    <h3 className="font-medium">Bitácora ({changes.length})</h3>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(!open)}>
                        {open ? "Ocultar" : "Ver"}
                    </button>
                </div>
                {open && (
                    <div className="border-base-300 rounded-box max-h-96 overflow-auto border">
                        <table className="table-sm table">
                            <thead className="bg-base-200 sticky top-0">
                                <tr>
                                    <th>Fecha</th>
                                    <th>Quién</th>
                                    <th>Qué</th>
                                    <th>Materia</th>
                                    <th>Antes</th>
                                    <th>Después</th>
                                    <th>Motivo</th>
                                </tr>
                            </thead>
                            <tbody>
                                {changes.map((change) => (
                                    <tr key={change.id}>
                                        <td className="text-xs whitespace-nowrap">
                                            {formatDateTime(change.changed_at)}
                                        </td>
                                        <td className="text-xs">
                                            {change.source === "CONSOLIDACION" ? "Consolidación" : ""}
                                            {change.changed_by ? ` ${change.changed_by}` : ""}
                                        </td>
                                        <td className="text-xs">
                                            {change.entity === "HISTORY" ? "Renglón" : "Intento"} ·{" "}
                                            {CHANGE_LABELS[change.change] ?? change.change}
                                        </td>
                                        <td className="text-xs">
                                            {subjectNames.get(`${change.entity}:${change.entity_id}`) ?? ""}
                                        </td>
                                        <td className="text-xs">{describe(change.before)}</td>
                                        <td className="text-xs">{describe(change.after)}</td>
                                        <td className="text-xs">{change.reason ?? ""}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
