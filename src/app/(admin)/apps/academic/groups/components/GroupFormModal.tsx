"use client";

import { useEffect, useMemo, useState } from "react";

import { IAcademicGroup, SchoolShift } from "@/interfaces/IAcademicGroup";
import { IAcademicStage } from "@/interfaces/IAcademicStage";
import { IProgramYear } from "@/interfaces/IProgramYear";
import { getApiErrorMessage } from "@/lib/apiError";
import { createAcademicGroup, updateAcademicGroup } from "@/services/academic-group.service";
import { getAcademicStagesByPrecedence } from "@/services/academic-stage.service";
import { getProgramYears } from "@/services/program-year.service";

import { ErrorAlert, FieldShell, SelectField, TextField } from "../../components/FormFields";
import { useCampuses } from "../../hooks/useCampuses";
import { gradeAsks, gradeLabel, isGradeOf } from "../../lib/grades";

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
    // program and modality only narrow the grades (the group keeps its grade)
    const [programId, setProgramId] = useState("");
    const [modalityId, setModalityId] = useState("");
    const [programYearId, setProgramYearId] = useState("");
    const [shift, setShift] = useState("");
    // its campus (plantel): exactly one (asked only with several). Its key
    // is of that campus only; its students take that campus's terms.
    const { options: campusOptions } = useCampuses();
    const [campusId, setCampusId] = useState("");
    // an older group tied to several campuses: one is to be chosen
    const [manyCampuses, setManyCampuses] = useState(false);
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
        const ids = (group?.campus_ids ?? []).map(String);
        setCampusId(ids.length === 1 ? ids[0] : "");
        setManyCampuses(ids.length > 1);
        setError(null);
    }, [isOpen, group]);

    // The program and modality of its grade (once the grades are read).
    useEffect(() => {
        if (!isOpen) return;
        const year = programYears.find((item) => item.id === group?.program_year_id);
        setProgramId(year?.academic_program_id != null ? String(year.academic_program_id) : "");
        setModalityId(year?.academic_modality_id != null ? String(year.academic_modality_id) : "");
    }, [isOpen, group, programYears]);

    const stageOptions = useMemo(
        () =>
            stages.map((stage) => ({ value: String(stage.id), label: stage.description || stage.academic_stage_key })),
        [stages],
    );

    // The stage's programs and the program's modalities that have grades;
    // the grades, of exactly what is chosen (see isGradeOf).
    const stageYears = useMemo(
        () => programYears.filter((year) => String(year.academic_stage_id) === stageId),
        [programYears, stageId],
    );
    const programOptions = useMemo(
        () =>
            [...new Set(stageYears.map((year) => year.academic_program_id).filter((id): id is number => id != null))]
                .map((id) => ({ value: String(id), label: programNames.get(id) ?? String(id) }))
                .sort((a, b) => a.label.localeCompare(b.label, "es", { numeric: true })),
        [stageYears, programNames],
    );
    const modalityOptions = useMemo(
        () =>
            programId
                ? [
                      ...new Set(
                          stageYears
                              .filter((year) => String(year.academic_program_id) === programId)
                              .map((year) => year.academic_modality_id)
                              .filter((id): id is number => id != null),
                      ),
                  ]
                      .map((id) => ({ value: String(id), label: modalityNames.get(id) ?? String(id) }))
                      .sort((a, b) => a.label.localeCompare(b.label, "es", { numeric: true }))
                : [],
        [stageYears, programId, modalityNames],
    );
    const programYearOptions = useMemo(
        () =>
            stageYears
                .filter((year) =>
                    isGradeOf(year, programId ? Number(programId) : null, modalityId ? Number(modalityId) : null),
                )
                .sort((a, b) => a.program_year_key.localeCompare(b.program_year_key, "es", { numeric: true }))
                .map((year) => ({ value: String(year.id), label: gradeLabel(year) })),
        [stageYears, programId, modalityId],
    );
    // no grades for what is chosen: the next choice first
    const gradeAsk = gradeAsks(
        !!stageId,
        programYearOptions.length,
        { chosen: !!programId, options: programOptions.length },
        { chosen: !!modalityId, options: modalityOptions.length },
    );

    // Only the campuses of its stage and grade (a group is where they are);
    // their campuses not read: every campus.
    const offeredCampuses = useMemo(() => {
        const stage = stages.find((item) => String(item.id) === stageId);
        const year = programYears.find((item) => String(item.id) === programYearId);
        return campusOptions.filter((campus) =>
            [stage?.campus_ids, year?.campus_ids].every((ids) => !ids || ids.includes(Number(campus.value))),
        );
    }, [campusOptions, stages, programYears, stageId, programYearId]);

    // The stage or grade changed: a chosen campus outside them goes (and if
    // only one is left to choose, it's that one).
    useEffect(() => {
        if (campusOptions.length <= 1) return;
        setCampusId((prev) => {
            const offered = offeredCampuses.map((campus) => campus.value);
            if (offered.includes(prev)) return prev;
            return offered.length === 1 ? offered[0] : "";
        });
    }, [campusOptions.length, offeredCampuses]);

    const changeStage = (value: string) => {
        setStageId(value);
        // a stage whose grades are all of a single program: that one
        const years = programYears.filter((year) => String(year.academic_stage_id) === value);
        const ids = new Set<number | null>(years.map((year) => year.academic_program_id ?? null));
        setProgramId(ids.size === 1 && !ids.has(null) ? String([...ids][0]) : "");
        setModalityId("");
        setProgramYearId("");
    };
    const changeProgram = (value: string) => {
        setProgramId(value);
        setModalityId("");
        setProgramYearId("");
    };
    const changeModality = (value: string) => {
        setModalityId(value);
        setProgramYearId("");
    };

    const handleSave = async () => {
        const trimmedKey = key.trim().toUpperCase();
        if (!isEdit && !trimmedKey) return setError("La clave es obligatoria");
        if (!stageId) return setError("El nivel es obligatorio");
        if (campusOptions.length > 1 && !campusId) return setError("Elige el plantel del grupo");
        const payload = {
            label: label.trim() || null,
            school_shift: shift || null,
            academic_stage_id: Number(stageId),
            program_year_id: programYearId ? Number(programYearId) : null,
            // (with a single campus, core ties it to that one)
            ...(campusOptions.length > 1 ? { campus_ids: [Number(campusId)] } : {}),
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
                    {programOptions.length > 0 && (
                        <SelectField
                            label="Programa"
                            value={programId}
                            options={programOptions}
                            onChange={changeProgram}
                            placeholder="Sin programa"
                        />
                    )}
                    {modalityOptions.length > 0 && (
                        <SelectField
                            label="Modalidad"
                            value={modalityId}
                            options={modalityOptions}
                            onChange={changeModality}
                            placeholder="Sin modalidad"
                        />
                    )}
                    {/* only when the stage has grades */}
                    {(!stageId || programYearOptions.length > 0 || !!gradeAsk) && (
                        <SelectField
                            label="Grado"
                            value={programYearId}
                            options={programYearOptions}
                            onChange={setProgramYearId}
                            placeholder={stageId ? (gradeAsk ?? "Sin grado") : "Selecciona primero el nivel"}
                            disabled={!stageId || !!gradeAsk}
                            hint="El programa y la modalidad del grupo son los de su grado."
                        />
                    )}
                    <SelectField
                        label="Turno"
                        value={shift}
                        options={SHIFT_OPTIONS}
                        onChange={setShift}
                        placeholder="Sin turno"
                    />
                    {/* not asked when its stage and grade leave a single campus:
                        it's that one (set above, and saved all the same) */}
                    {campusOptions.length > 1 && !(stageId && offeredCampuses.length === 1) && (
                        <FieldShell
                            label="Plantel *"
                            className="md:col-span-2"
                            hint={
                                manyCampuses
                                    ? "El grupo estaba en varios planteles: elige el suyo (un grupo es de un solo plantel)."
                                    : "Un grupo es de un solo plantel; su clave no puede usarse en otro."
                            }>
                            <div className="flex flex-wrap gap-x-6 gap-y-2 py-2">
                                {!stageId && (
                                    <span className="text-base-content/60 text-sm">Primero elige el nivel.</span>
                                )}
                                {stageId && offeredCampuses.length === 0 && (
                                    <span className="text-base-content/60 text-sm">
                                        El nivel y el grado elegidos no comparten ningún plantel.
                                    </span>
                                )}
                                {(stageId ? offeredCampuses : []).map((campus) => (
                                    <label
                                        key={campus.value}
                                        className="label cursor-pointer justify-start gap-2 text-sm">
                                        <input
                                            type="radio"
                                            name="group-campus"
                                            className="radio radio-sm"
                                            checked={campusId === campus.value}
                                            onChange={() => setCampusId(campus.value)}
                                        />
                                        {campus.label}
                                    </label>
                                ))}
                            </div>
                        </FieldShell>
                    )}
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
