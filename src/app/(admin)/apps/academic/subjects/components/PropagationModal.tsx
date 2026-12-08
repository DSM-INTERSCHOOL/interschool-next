"use client";

import { useEffect, useState } from "react";

import { PropagationChoice } from "../hooks/useSubjectForm";

interface PropagationModalProps {
    choice: PropagationChoice | null; // null: closed
    saving: boolean;
    onCancel: () => void;
    onSave: (years: string[], curricula: boolean) => void;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// Confirms a change of a subject's classification (faculty, academy,
// department, category) and says where it goes: the group subjects of the
// current years that took the old one (those with something, checked) and,
// only if asked, the curriculum subjects that did.
export function PropagationModal({ choice, saving, onCancel, onSave }: PropagationModalProps) {
    const [years, setYears] = useState<string[]>([]);
    const [curricula, setCurricula] = useState(false);

    useEffect(() => {
        if (!choice) return;
        setYears(choice.years.filter((year) => year.count > 0).map((year) => year.key));
        setCurricula(false);
    }, [choice]);

    if (!choice) return null;

    const nothing = choice.years.every((year) => year.count === 0) && choice.curriculumSubjects === 0;

    const toggle = (key: string) =>
        setYears((prev) => (prev.includes(key) ? prev.filter((value) => value !== key) : [...prev, key]));

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-lg">
                <h3 className="text-lg font-bold">Aplicar el cambio de clasificación</h3>
                <p className="text-base-content/70 mt-2 text-sm">
                    La materia se guarda con la nueva clasificación. Elige también a qué materias que tomaron la
                    anterior se aplica; las que tienen una propia no cambian.
                </p>
                {nothing && (
                    <p className="text-info mt-2 text-sm">
                        Ninguna materia de grupo de los ciclos vigentes ni del plan de estudios tiene la clasificación
                        anterior: solo cambia la materia.
                    </p>
                )}

                <div className="mt-4 space-y-2">
                    <p className="text-sm font-semibold">Materias de grupo del ciclo</p>
                    {choice.years.length === 0 && (
                        <p className="text-base-content/60 text-sm">No hay ciclos vigentes.</p>
                    )}
                    {choice.years.map((year) => (
                        <label
                            key={year.key}
                            className={`label justify-start gap-2 text-sm ${year.count === 0 ? "opacity-60" : "cursor-pointer"}`}>
                            <input
                                type="checkbox"
                                className="checkbox checkbox-sm"
                                checked={years.includes(year.key)}
                                disabled={year.count === 0 || saving}
                                onChange={() => toggle(year.key)}
                            />
                            {year.label}
                            <span className="text-base-content/60">
                                ({year.count === 0 ? "ninguna" : plural(year.count, "materia", "materias")})
                            </span>
                        </label>
                    ))}
                </div>

                {choice.curriculumSubjects > 0 && (
                    <div className="mt-4 space-y-2">
                        <p className="text-sm font-semibold">Planes de estudio</p>
                        <label className="label cursor-pointer justify-start gap-2 text-sm">
                            <input
                                type="checkbox"
                                className="checkbox checkbox-sm"
                                checked={curricula}
                                disabled={saving}
                                onChange={(e) => setCurricula(e.target.checked)}
                            />
                            Aplicar también a los planes de estudio
                            <span className="text-base-content/60">
                                ({plural(choice.curriculumSubjects, "materia", "materias")})
                            </span>
                        </label>
                        <p className="text-base-content/60 text-xs">
                            Las actas toman la clasificación del plan antes que la de la materia.
                        </p>
                    </div>
                )}

                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onCancel} disabled={saving}>
                        Cancelar
                    </button>
                    <button className="btn btn-primary" onClick={() => onSave(years, curricula)} disabled={saving}>
                        {saving ? <span className="loading loading-spinner loading-sm"></span> : "Guardar"}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={saving ? undefined : onCancel}></div>
        </div>
    );
}
