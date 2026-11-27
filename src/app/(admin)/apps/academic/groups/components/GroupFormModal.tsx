"use client";

import { useEffect, useMemo, useState } from "react";

import { IAcademicGroup, SchoolShift } from "@/interfaces/IAcademicGroup";
import { IAcademicStage } from "@/interfaces/IAcademicStage";
import { IProgramYear } from "@/interfaces/IProgramYear";
import { getApiErrorMessage } from "@/lib/apiError";
import { createAcademicGroup, updateAcademicGroup } from "@/services/academic-group.service";
import { getAcademicStagesByPrecedence } from "@/services/academic-stage.service";
import { getProgramYears } from "@/services/program-year.service";

import { ErrorAlert, SelectField, TextField } from "../../components/FormFields";

const SHIFT_OPTIONS = [
    { value: SchoolShift.MATUTINO, label: "Matutino" },
    { value: SchoolShift.VESPERTINO, label: "Vespertino" },
];

interface GroupFormModalProps {
    isOpen: boolean;
    group: IAcademicGroup | null; // null = new group
    programNames: Map<number, string>;
    modalityNames: Map<number, string>;
    onClose: () => void;
    onSaved: (message: string) => void;
}

// Creates or edits a core academic group. The key is fixed once created:
// course-graph courses and enrollments refer to the group by key.
export function GroupFormModal({ isOpen, group, programNames, modalityNames, onClose, onSaved }: GroupFormModalProps) {
    const isEdit = !!group;
    const [stages, setStages] = useState<IAcademicStage[]>([]);
    const [programYears, setProgramYears] = useState<IProgramYear[]>([]);
    const [catalogError, setCatalogError] = useState<string | null>(null);
    const [key, setKey] = useState("");
    const [label, setLabel] = useState("");
    const [stageId, setStageId] = useState("");
    const [programYearId, setProgramYearId] = useState("");
    const [shift, setShift] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen || stages.length > 0) return;
        Promise.all([getAcademicStagesByPrecedence(), getProgramYears()])
            .then(([stageList, yearList]) => {
                setStages(stageList);
                setProgramYears(yearList);
            })
            .catch(() => setCatalogError("No se pudieron cargar los niveles y grados"));
    }, [isOpen, stages.length]);

    useEffect(() => {
        if (!isOpen) return;
        setKey(group?.academic_group_key ?? "");
        setLabel(group?.label ?? "");
        setStageId(group?.academic_stage_id != null ? String(group.academic_stage_id) : "");
        setProgramYearId(group?.program_year_id != null ? String(group.program_year_id) : "");
        setShift(group?.school_shift ?? "");
        setError(null);
    }, [isOpen, group]);

    const stageOptions = useMemo(
        () =>
            stages.map((stage) => ({ value: String(stage.id), label: stage.description || stage.academic_stage_key })),
        [stages],
    );

    // Grades of the selected stage, labelled with their program and modality.
    const programYearOptions = useMemo(
        () =>
            programYears
                .filter((year) => String(year.academic_stage_id) === stageId)
                .map((year) => {
                    const parts = [
                        programNames.get(year.academic_program_id),
                        year.academic_modality_id != null ? modalityNames.get(year.academic_modality_id) : null,
                        year.description || year.program_year_key,
                    ].filter(Boolean);
                    return { value: String(year.id), label: parts.join(" · ") };
                })
                .sort((a, b) => a.label.localeCompare(b.label, "es", { numeric: true })),
        [programYears, stageId, programNames, modalityNames],
    );

    const changeStage = (value: string) => {
        setStageId(value);
        setProgramYearId("");
    };

    const handleSave = async () => {
        const trimmedKey = key.trim().toUpperCase();
        if (!isEdit && !trimmedKey) return setError("La clave es obligatoria");
        if (!stageId) return setError("El nivel es obligatorio");
        const payload = {
            label: label.trim() || null,
            school_shift: shift || null,
            academic_stage_id: Number(stageId),
            program_year_id: programYearId ? Number(programYearId) : null,
        };
        try {
            setSaving(true);
            setError(null);
            if (group) {
                await updateAcademicGroup(group.id, payload);
                onSaved(`Grupo ${group.academic_group_key} actualizado`);
            } else {
                await createAcademicGroup({ ...payload, academic_group_key: trimmedKey });
                onSaved(`Grupo ${trimmedKey} creado`);
            }
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al guardar el grupo"));
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-2xl">
                <h3 className="text-lg font-bold">{isEdit ? "Editar grupo" : "Nuevo grupo"}</h3>

                <div className="mt-4">
                    <ErrorAlert message={error ?? catalogError} />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <TextField
                        label="Clave"
                        value={key}
                        onChange={(value) => setKey(value.toUpperCase())}
                        placeholder="Ej. SE1A"
                        disabled={isEdit}
                        hint={
                            isEdit
                                ? "La clave no se puede cambiar: las materias e inscripciones la usan."
                                : "Única dentro del nivel y grado."
                        }
                    />
                    <TextField
                        label="Etiqueta"
                        value={label}
                        onChange={setLabel}
                        placeholder="Igual a la clave si se deja vacía"
                    />
                    <SelectField
                        label="Nivel"
                        value={stageId}
                        options={stageOptions}
                        onChange={changeStage}
                        placeholder={stages.length ? "Selecciona un nivel" : "Cargando niveles..."}
                    />
                    <SelectField
                        label="Grado"
                        value={programYearId}
                        options={programYearOptions}
                        onChange={setProgramYearId}
                        placeholder={stageId ? "Sin grado" : "Selecciona primero el nivel"}
                        disabled={!stageId}
                        hint="Programa · modalidad · grado. El programa del grupo es el del grado."
                    />
                    <SelectField
                        label="Turno"
                        value={shift}
                        options={SHIFT_OPTIONS}
                        onChange={setShift}
                        placeholder="Sin turno"
                    />
                </div>

                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
                        Cancelar
                    </button>
                    <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                        {saving ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : isEdit ? (
                            "Actualizar"
                        ) : (
                            "Crear"
                        )}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onClose()}></div>
        </div>
    );
}
