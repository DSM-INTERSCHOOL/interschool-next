"use client";

import { useEffect, useState } from "react";

import { CourseTreeNode } from "@/interfaces/ICourse";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { updateCourse } from "@/services/course.service";

import { CheckboxField, ErrorAlert, TextField } from "../../components/FormFields";

export type CourseFormTarget = { mode: "edit"; course: CourseTreeNode };

interface CourseFormModalProps {
    target: CourseFormTarget | null;
    onClose: () => void;
    onSaved: () => void;
}

// Edits one of the group's courses. Subjects are added with AddCoursesModal.
export function CourseFormModal({ target, onClose, onSaved }: CourseFormModalProps) {
    const [name, setName] = useState("");
    const [position, setPosition] = useState("");
    const [labelGroupId, setLabelGroupId] = useState("");
    const [divisible, setDivisible] = useState(false);
    const [totalHours, setTotalHours] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!target) return;
        const { course } = target;
        setError(null);
        setName(course.name);
        setPosition(course.position != null ? String(course.position) : "");
        setLabelGroupId(course.label_group_id ?? "");
        setDivisible(!!course.divisible);
        setTotalHours(course.total_hours != null ? String(course.total_hours) : "");
    }, [target]);

    const handleSave = async () => {
        if (!target) return;
        const positionValue = position.trim() === "" ? null : Number(position);
        if (!name.trim()) return setError("Escribe el nombre de la materia");
        if (positionValue !== null && !Number.isInteger(positionValue))
            return setError("La posición debe ser un número entero");
        const hoursValue = totalHours.trim() === "" ? null : Number(totalHours);
        if (hoursValue !== null && (!Number.isFinite(hoursValue) || hoursValue < 0))
            return setError("Las horas efectivas deben ser un número mayor o igual a 0");
        try {
            setSaving(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            await updateCourse({
                schoolId,
                courseId: target.course.course_id,
                dto: {
                    name: name.trim(),
                    position: positionValue,
                    label_group_id: labelGroupId.trim() || null,
                    divisible,
                    total_hours: hoursValue,
                },
            });
            onSaved();
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al guardar la materia"));
        } finally {
            setSaving(false);
        }
    };

    if (!target) return null;

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-2xl">
                <h3 className="text-lg font-bold">Editar materia del grupo</h3>
                <p className="text-base-content/70 mt-1 font-mono text-sm">
                    {target.course.subject_id} · {target.course.course_id}
                </p>

                <div className="mt-4">
                    <ErrorAlert message={error} />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <TextField label="Nombre" value={name} onChange={setName} className="md:col-span-2" />
                    <TextField
                        label="Posición"
                        type="number"
                        value={position}
                        onChange={setPosition}
                        hint="Orden de la materia en las boletas y listas."
                    />
                    <TextField label="Etiqueta del grupo" value={labelGroupId} onChange={setLabelGroupId} />
                    <TextField
                        label="Horas efectivas de clase"
                        type="number"
                        value={totalHours}
                        onChange={setTotalHours}
                        step="any"
                        inputMode="decimal"
                        hint="Horas de clase impartidas al grupo en el ciclo. Vacío: sin capturar."
                    />
                    <CheckboxField
                        label="Divisible en bloques"
                        checked={divisible}
                        onChange={setDivisible}
                        hint="Los alumnos se reparten en bloques (por ejemplo, talleres u optativas)."
                    />
                </div>

                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
                        Cancelar
                    </button>
                    <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                        {saving ? <span className="loading loading-spinner loading-sm"></span> : "Actualizar"}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onClose()}></div>
        </div>
    );
}
