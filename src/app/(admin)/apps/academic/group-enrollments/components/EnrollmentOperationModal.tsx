"use client";

import { useState } from "react";

import { EnrollmentOperation, EnrollmentOperationInput } from "@/services/group-student.service";

export interface OperationCourse {
    key: string;
    name: string;
    detail?: string; // shown in parentheses (the subject)
    grades: number; // the student's grades in it (with its sub-courses)
}

interface EnrollmentOperationModalProps {
    // BAJA on an active enrollment (where CANCELACION can be chosen too);
    // REACTIVACION or CANCELACION on a withdrawn one
    operation: EnrollmentOperation;
    studentName: string;
    placement: string; // the stage (and group)
    courses: OperationCourse[];
    saving: boolean;
    onCancel: () => void;
    onConfirm: (operation: EnrollmentOperation, input: EnrollmentOperationInput) => void;
}

const today = () => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const grades = (count: number) => (count === 1 ? "1 calificación" : `${count} calificaciones`);

const LABELS: Record<EnrollmentOperation, { title: string; date: string; confirm: string }> = {
    BAJA: { title: "Dar de baja", date: "Fecha de la baja", confirm: "Dar de baja" },
    REACTIVACION: { title: "Reactivar inscripción", date: "Fecha de reactivación", confirm: "Reactivar" },
    CANCELACION: { title: "Cancelar inscripción", date: "Fecha de cancelación", confirm: "Cancelar inscripción" },
};

// A withdrawal (baja: reversible, the grades are kept), a cancellation (final:
// the grades are deleted) or a reactivation of a group enrollment, with its
// date, its fecha efectiva (for the finance module), the reason and notes.
export function EnrollmentOperationModal({
    operation: initial,
    studentName,
    placement,
    courses,
    saving,
    onCancel,
    onConfirm,
}: EnrollmentOperationModalProps) {
    const [operation, setOperation] = useState<EnrollmentOperation>(initial);
    const [operationDate, setOperationDate] = useState(today);
    const [effectiveDate, setEffectiveDate] = useState(today);
    const [reason, setReason] = useState("");
    const [notes, setNotes] = useState("");
    const [accepted, setAccepted] = useState(false);

    const labels = LABELS[operation];
    const lost = operation === "CANCELACION" ? courses.reduce((total, course) => total + course.grades, 0) : 0;
    const needsReason = operation !== "REACTIVACION";
    const ready = !!operationDate && (!needsReason || !!reason.trim()) && (lost === 0 || accepted);

    const confirm = () =>
        onConfirm(operation, {
            operation_date: operationDate,
            effective_date: effectiveDate || null,
            reason: needsReason ? reason.trim() : null,
            notes: notes.trim() || null,
        });

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-xl">
                <h3 className="text-lg font-bold">{labels.title}</h3>
                <p className="text-base-content/80 mt-2 text-sm">
                    <strong>{studentName}</strong> en <strong>{placement}</strong>
                </p>

                {initial === "BAJA" && (
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        {(
                            [
                                ["BAJA", "Baja", "Reversible: se conservan sus calificaciones para reactivarla."],
                                [
                                    "CANCELACION",
                                    "Cancelación",
                                    "Definitiva: se borran la inscripción y sus calificaciones.",
                                ],
                            ] as const
                        ).map(([value, label, hint]) => (
                            <label
                                key={value}
                                className={`rounded-box border p-3 ${operation === value ? "border-primary bg-primary/5" : "border-base-300"} cursor-pointer`}>
                                <span className="flex items-center gap-2 font-medium">
                                    <input
                                        type="radio"
                                        className="radio radio-sm radio-primary"
                                        checked={operation === value}
                                        disabled={saving}
                                        onChange={() => {
                                            setOperation(value);
                                            setAccepted(false);
                                        }}
                                    />
                                    {label}
                                </span>
                                <span className="text-base-content/60 mt-1 block text-xs">{hint}</span>
                            </label>
                        ))}
                    </div>
                )}

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="form-control">
                        <span className="label-text mb-1">
                            {labels.date}
                            <span className="text-error"> *</span>
                        </span>
                        <input
                            type="date"
                            className="input w-full"
                            value={operationDate}
                            disabled={saving}
                            onChange={(e) => setOperationDate(e.target.value)}
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text mb-1">Fecha efectiva</span>
                        <input
                            type="date"
                            className="input w-full"
                            value={effectiveDate}
                            disabled={saving}
                            onChange={(e) => setEffectiveDate(e.target.value)}
                        />
                    </label>
                    {needsReason && (
                        <label className="form-control sm:col-span-2">
                            <span className="label-text mb-1">
                                Motivo<span className="text-error"> *</span>
                            </span>
                            <input
                                className="input w-full"
                                maxLength={500}
                                value={reason}
                                disabled={saving}
                                onChange={(e) => setReason(e.target.value)}
                            />
                        </label>
                    )}
                    <label className="form-control sm:col-span-2">
                        <span className="label-text mb-1">Observaciones</span>
                        <textarea
                            className="textarea w-full"
                            rows={2}
                            maxLength={2000}
                            value={notes}
                            disabled={saving}
                            onChange={(e) => setNotes(e.target.value)}
                        />
                    </label>
                </div>

                <p className="text-base-content/80 mt-4 text-sm">
                    {courses.length === 0
                        ? "No tiene materias del nivel inscritas."
                        : operation === "BAJA"
                          ? "Sale de estas materias y deja de aparecer en el registro de calificaciones, actas, boletas y concentrados; sus calificaciones se conservan y se recuperan al reactivarla:"
                          : operation === "REACTIVACION"
                            ? "Regresa a su mismo grupo y a estas materias, con sus calificaciones:"
                            : "Sale de estas materias y sus calificaciones se eliminan:"}
                </p>
                {courses.length > 0 && (
                    <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-sm">
                        {courses.map((course) => (
                            <li key={course.key} className="flex flex-wrap gap-x-2">
                                <span>
                                    {course.name}
                                    {course.detail && <span className="text-base-content/60"> ({course.detail})</span>}
                                </span>
                                <span
                                    className={
                                        operation === "CANCELACION" && course.grades > 0
                                            ? "text-error"
                                            : "text-base-content/60"
                                    }>
                                    · {course.grades > 0 ? grades(course.grades) : "sin calificaciones"}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}

                {lost > 0 && (
                    <div className="alert alert-warning mt-4">
                        <span className="iconify lucide--alert-triangle size-5"></span>
                        <label className="label cursor-pointer justify-start gap-2 text-sm whitespace-normal">
                            <input
                                type="checkbox"
                                className="checkbox checkbox-sm"
                                checked={accepted}
                                disabled={saving}
                                onChange={(e) => setAccepted(e.target.checked)}
                            />
                            Se eliminarán {grades(lost)} y la inscripción. La cancelación es definitiva.
                        </label>
                    </div>
                )}

                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onCancel} disabled={saving}>
                        Cerrar
                    </button>
                    <button
                        className={`btn ${operation === "REACTIVACION" ? "btn-primary" : "btn-error"}`}
                        onClick={confirm}
                        disabled={saving || !ready}>
                        {saving ? <span className="loading loading-spinner loading-sm"></span> : labels.confirm}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onCancel()}></div>
        </div>
    );
}
