"use client";

import { useMemo, useState } from "react";

import { GroupChangePreview } from "@/services/enrollment.service";

export interface GroupChangeChoice {
    moves: { from: string; to: string }[];
    drops: string[];
    enroll: string[];
}

interface GroupChangeModalProps {
    studentName: string;
    oldGroup: string;
    newGroup: string;
    preview: GroupChangePreview;
    saving: boolean;
    onCancel: () => void;
    onConfirm: (choice: GroupChangeChoice) => void;
}

const grades = (count: number) => (count === 1 ? "1 calificación" : `${count} calificaciones`);

// Confirms a change of group before it's saved: the old group's subjects
// (blocks aside) leave with it. Those with an equivalent (the same subject)
// in the new group carry their grades there unless unchecked; the rest are
// dropped. Deleting grades (no equivalent, or not carried) needs an explicit
// "irreversible" confirmation. The new group's subjects are enrolled in
// (checked by default).
export function GroupChangeModal({
    studentName,
    oldGroup,
    newGroup,
    preview,
    saving,
    onCancel,
    onConfirm,
}: GroupChangeModalProps) {
    const equivalents = preview.old_courses.filter((course) => course.equivalent);
    const withoutEquivalent = preview.old_courses.filter((course) => !course.equivalent);
    const [carry, setCarry] = useState<Set<string>>(() => new Set(equivalents.map((course) => course.course_id)));
    const [enroll, setEnroll] = useState<Set<string>>(
        () => new Set(preview.new_courses.filter((course) => !course.enrolled).map((course) => course.course_id)),
    );
    const [accepted, setAccepted] = useState(false);

    // the new courses the carried grades go to: enrolled in all the same
    const carriedTo = useMemo(
        () =>
            new Set(
                equivalents
                    .filter((course) => carry.has(course.course_id))
                    .map((course) => course.equivalent!.course_id),
            ),
        [equivalents, carry],
    );
    const lost = [...withoutEquivalent, ...equivalents.filter((course) => !carry.has(course.course_id))].reduce(
        (total, course) => total + course.grades,
        0,
    );
    const needsAccept = lost > 0;

    const toggle = (set: Set<string>, change: (next: Set<string>) => void, id: string) => {
        const next = new Set(set);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        change(next);
    };

    const confirm = () =>
        onConfirm({
            moves: equivalents
                .filter((course) => carry.has(course.course_id))
                .map((course) => ({ from: course.course_id, to: course.equivalent!.course_id })),
            drops: [
                ...withoutEquivalent.map((course) => course.course_id),
                ...equivalents.filter((course) => !carry.has(course.course_id)).map((course) => course.course_id),
            ],
            enroll: [...enroll].filter((id) => !carriedTo.has(id)),
        });

    return (
        <div className="modal modal-open">
            <div className="modal-box flex max-h-[90vh] max-w-3xl flex-col">
                <h3 className="text-lg font-bold">
                    Cambio de grupo: {oldGroup} → {newGroup}
                </h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    {studentName} deja las materias del grupo {oldGroup}. Sus calificaciones no aparecerán en actas ni
                    boletas de ese grupo.
                </p>

                <div className="mt-4 min-h-0 flex-1 space-y-5 overflow-y-auto">
                    {equivalents.length > 0 && (
                        <section>
                            <h4 className="text-sm font-semibold">Materias con equivalente en {newGroup}</h4>
                            <p className="text-base-content/60 text-xs">
                                Marcadas: sus calificaciones pasan a la materia del nuevo grupo.
                            </p>
                            <ul className="mt-2 space-y-1">
                                {equivalents.map((course) => (
                                    <li key={course.course_id}>
                                        <label className="label cursor-pointer justify-start gap-2 text-sm">
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-sm"
                                                checked={carry.has(course.course_id)}
                                                disabled={saving}
                                                onChange={() => toggle(carry, setCarry, course.course_id)}
                                            />
                                            <span>
                                                {course.name}
                                                <span className="text-base-content/60"> ({course.subject_id})</span>
                                            </span>
                                            <span className="text-base-content/60">· {grades(course.grades)}</span>
                                            {!carry.has(course.course_id) && course.grades > 0 && (
                                                <span className="text-error text-xs">se eliminan</span>
                                            )}
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {withoutEquivalent.length > 0 && (
                        <section>
                            <h4 className="text-sm font-semibold">Materias sin equivalente: se dan de baja</h4>
                            <ul className="mt-2 space-y-1 text-sm">
                                {withoutEquivalent.map((course) => (
                                    <li key={course.course_id} className="flex gap-2">
                                        <span>
                                            {course.name}
                                            <span className="text-base-content/60"> ({course.subject_id})</span>
                                        </span>
                                        <span className={course.grades > 0 ? "text-error" : "text-base-content/60"}>
                                            ·{" "}
                                            {course.grades > 0
                                                ? `${grades(course.grades)} se eliminan`
                                                : "sin calificaciones"}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {preview.new_courses.length > 0 && (
                        <section>
                            <h4 className="text-sm font-semibold">Materias de {newGroup}</h4>
                            <p className="text-base-content/60 text-xs">
                                Se inscribe en las marcadas (con sus submaterias); las de bloque se asignan aparte.
                            </p>
                            <ul className="mt-2 space-y-1">
                                {preview.new_courses.map((course) => {
                                    const forced = carriedTo.has(course.course_id);
                                    return (
                                        <li key={course.course_id}>
                                            <label className="label cursor-pointer justify-start gap-2 text-sm">
                                                <input
                                                    type="checkbox"
                                                    className="checkbox checkbox-sm"
                                                    checked={course.enrolled || forced || enroll.has(course.course_id)}
                                                    disabled={saving || course.enrolled || forced}
                                                    onChange={() => toggle(enroll, setEnroll, course.course_id)}
                                                />
                                                <span>
                                                    {course.name}
                                                    <span className="text-base-content/60"> ({course.subject_id})</span>
                                                </span>
                                                {course.enrolled && (
                                                    <span className="text-base-content/60 text-xs">ya inscrito</span>
                                                )}
                                                {forced && (
                                                    <span className="text-base-content/60 text-xs">
                                                        recibe sus calificaciones
                                                    </span>
                                                )}
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    )}
                </div>

                {needsAccept && (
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
                    <button
                        className="btn btn-primary"
                        onClick={confirm}
                        disabled={saving || (needsAccept && !accepted)}>
                        {saving ? <span className="loading loading-spinner loading-sm"></span> : "Cambiar de grupo"}
                    </button>
                </div>
            </div>
        </div>
    );
}
