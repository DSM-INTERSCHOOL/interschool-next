"use client";

import { ReactNode, useEffect, useState } from "react";

export interface DroppedCourse {
    key: string;
    name: string;
    detail?: string; // shown in parentheses (the subject, the group...)
    grades: number; // the student's grades in it (with its sub-courses)
}

interface CourseDropModalProps {
    isOpen: boolean;
    title: string;
    intro: ReactNode;
    courses: DroppedCourse[]; // the courses left (those with grades, at least)
    confirmLabel: string;
    saving: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}

const grades = (count: number) => (count === 1 ? "1 calificación" : `${count} calificaciones`);

// Confirms taking a student out of courses (a group's, or one course). When
// they have grades in them, those are deleted with the enrollment, so the
// "irreversible" box must be checked first.
export function CourseDropModal({
    isOpen,
    title,
    intro,
    courses,
    confirmLabel,
    saving,
    onCancel,
    onConfirm,
}: CourseDropModalProps) {
    const [accepted, setAccepted] = useState(false);
    useEffect(() => {
        if (isOpen) setAccepted(false);
    }, [isOpen]);

    if (!isOpen) return null;
    const lost = courses.reduce((total, course) => total + course.grades, 0);

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-lg">
                <h3 className="text-lg font-bold">{title}</h3>
                <div className="text-base-content/80 mt-2 text-sm">{intro}</div>
                {courses.length > 0 && (
                    <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto text-sm">
                        {courses.map((course) => (
                            <li key={course.key} className="flex flex-wrap gap-x-2">
                                <span>
                                    {course.name}
                                    {course.detail && <span className="text-base-content/60"> ({course.detail})</span>}
                                </span>
                                <span className={course.grades > 0 ? "text-error" : "text-base-content/60"}>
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
                            Se eliminarán {grades(lost)}. El movimiento es irreversible.
                        </label>
                    </div>
                )}
                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onCancel} disabled={saving}>
                        Cancelar
                    </button>
                    <button className="btn btn-error" onClick={onConfirm} disabled={saving || (lost > 0 && !accepted)}>
                        {saving ? <span className="loading loading-spinner loading-sm"></span> : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
