"use client";

import { useMemo } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { TermKey } from "@/interfaces/ITerm";

import { CheckboxField, ErrorAlert, FormSection, SelectField, TextField } from "../components/FormFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useAcademicYearOptions } from "../hooks/useCoreGroups";
import { TERM_SCOPE_OPTIONS, TERM_STATUS_OPTIONS, TERM_TYPE_OPTIONS, termsListPath } from "./constants";
import { TermFormData, useTermForm } from "./hooks";

interface TermFormPageProps {
    termKey?: TermKey;
    initialYear?: string;
    initialStage?: string;
}

export default function TermFormPage({ termKey, initialYear, initialStage }: TermFormPageProps) {
    const { formData, updateFormField, isEdit, loading, saveLoading, error, saveError, handleSave } = useTermForm(
        termKey,
        initialYear,
        initialStage,
    );
    const { stages, programs, modalities } = useAcademicOptions();
    const { years } = useAcademicYearOptions();

    const stagePrograms = useMemo(
        () => programs.filter((program) => !program.stageKey || program.stageKey === formData.academic_stage_id),
        [programs, formData.academic_stage_id],
    );
    const programModalities = useMemo(
        () =>
            modalities.filter(
                (modality) => !modality.programKey || modality.programKey === formData.academic_program_id,
            ),
        [modalities, formData.academic_program_id],
    );

    const text =
        <K extends keyof TermFormData>(key: K) =>
        (value: string) =>
            updateFormField(key, value as TermFormData[K]);
    const flag = (key: "is_final" | "is_filtered") => (value: boolean) => updateFormField(key, value);

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando periodo..." />
            </div>
        );
    }

    const backPath = termsListPath(
        termKey?.academicYearId ?? formData.academic_year_id,
        termKey?.academicStageId ?? formData.academic_stage_id,
    );
    const lockedHint = isEdit ? "No se puede modificar." : undefined;

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <ErrorAlert message={error} />
                <ErrorAlert message={saveError} />

                <FormSection title="Identificación">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                        <SelectField
                            label="Ciclo escolar"
                            value={formData.academic_year_id}
                            options={years}
                            onChange={text("academic_year_id")}
                            placeholder="Selecciona un ciclo"
                            disabled={isEdit}
                            hint={lockedHint}
                        />
                        <SelectField
                            label="Nivel académico"
                            value={formData.academic_stage_id}
                            options={stages}
                            onChange={text("academic_stage_id")}
                            placeholder="Selecciona un nivel"
                            disabled={isEdit}
                            hint={lockedHint}
                        />
                        <TextField
                            label="Clave"
                            value={formData.term_id}
                            onChange={text("term_id")}
                            placeholder="Ej. 1"
                            disabled={isEdit}
                            hint={isEdit ? "No se puede modificar." : "Única en el ciclo y nivel."}
                        />
                        <TextField
                            label="Descripción"
                            value={formData.description}
                            onChange={text("description")}
                            placeholder="Ej. P1"
                        />
                        <SelectField
                            label="Programa"
                            value={formData.academic_program_id}
                            options={stagePrograms}
                            onChange={text("academic_program_id")}
                            placeholder="Todos los programas"
                            disabled={!formData.academic_stage_id}
                        />
                        <SelectField
                            label="Modalidad"
                            value={formData.academic_modality_id}
                            options={programModalities}
                            onChange={text("academic_modality_id")}
                            placeholder="Todas las modalidades"
                            disabled={!formData.academic_program_id}
                        />
                    </div>
                </FormSection>

                <FormSection title="Clasificación">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                        <SelectField
                            label="Tipo"
                            value={formData.type}
                            options={TERM_TYPE_OPTIONS}
                            onChange={text("type")}
                        />
                        <SelectField
                            label="Estado"
                            value={formData.status}
                            options={TERM_STATUS_OPTIONS}
                            onChange={text("status")}
                        />
                        <SelectField
                            label="Alcance"
                            value={formData.scope}
                            options={TERM_SCOPE_OPTIONS}
                            onChange={text("scope")}
                            placeholder="Selecciona un alcance"
                        />
                        <div className="flex items-end">
                            <CheckboxField
                                label="Periodo final"
                                checked={formData.is_final}
                                onChange={flag("is_final")}
                            />
                        </div>
                    </div>
                </FormSection>

                <FormSection title="Captura y publicación">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <TextField
                            label="Apertura de captura"
                            type="datetime-local"
                            value={formData.opening_time}
                            onChange={text("opening_time")}
                        />
                        <TextField
                            label="Cierre de captura"
                            type="datetime-local"
                            value={formData.closing_time}
                            onChange={text("closing_time")}
                        />
                        <TextField
                            label="Publicación"
                            type="datetime-local"
                            value={formData.publication_time}
                            onChange={text("publication_time")}
                        />
                        <TextField
                            label="Inicio de asistencia"
                            type="date"
                            value={formData.attendance_start_date}
                            onChange={text("attendance_start_date")}
                        />
                        <TextField
                            label="Fin de asistencia"
                            type="date"
                            value={formData.attendance_end_date}
                            onChange={text("attendance_end_date")}
                        />
                    </div>
                </FormSection>

                <FormSection title="Filtro">
                    <CheckboxField
                        label="Periodo filtrado"
                        checked={formData.is_filtered}
                        onChange={flag("is_filtered")}
                        hint="Aplica solo a los alumnos que cumplen la condición."
                    />
                    {formData.is_filtered && (
                        <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-2">
                            <TextField
                                label="Condición"
                                value={formData.filter_condition}
                                onChange={text("filter_condition")}
                            />
                            <TextField
                                label="Fórmula"
                                value={formData.filter_formula}
                                onChange={text("filter_formula")}
                            />
                        </div>
                    )}
                </FormSection>

                <div className="mt-6 flex justify-end gap-2">
                    <Link href={backPath} className="btn btn-ghost">
                        Cancelar
                    </Link>
                    <button className="btn btn-primary" onClick={handleSave} disabled={saveLoading}>
                        {saveLoading ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : isEdit ? (
                            "Actualizar"
                        ) : (
                            "Guardar"
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
