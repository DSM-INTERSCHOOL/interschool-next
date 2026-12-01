"use client";

import { useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { TermKey } from "@/interfaces/ITerm";

import { CheckboxField, ErrorAlert, FormSection, SelectField, TextField } from "../components/FormFields";
import { RELATION_AGGREGATION_OPTIONS } from "../curriculums/constants";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useAcademicYearOptions } from "../hooks/useCoreGroups";
import { SubTermsModal } from "./components/SubTermsModal";
import {
    TERM_STATUS_OPTIONS,
    TERM_TYPE_OPTIONS,
    isCalculatedType,
    onlyDigits,
    optionLabel,
    termsListPath,
} from "./constants";
import { TermFormData, useTermForm } from "./hooks";
import { describeRules, weightedAttributes } from "./lib/subTerms";

interface TermFormPageProps {
    termKey?: TermKey;
    initialYear?: string;
    initialStage?: string;
}

export default function TermFormPage({ termKey, initialYear, initialStage }: TermFormPageProps) {
    const {
        formData,
        updateFormField,
        isEdit,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
        isResult,
        definition,
        setDefinition,
        savedDefinition,
        candidates,
        candidatesLoading,
    } = useTermForm(termKey, initialYear, initialStage);
    // The definition modal; `previousType`: the type to go back to when the
    // first definition is cancelled.
    const [defining, setDefining] = useState(false);
    const [previousType, setPreviousType] = useState<string | null>(null);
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
    const flag = (key: "is_filtered") => (value: boolean) => updateFormField(key, value);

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
    const canDefine = !!formData.academic_year_id && !!formData.academic_stage_id;

    const changeType = (value: string) => {
        if (isCalculatedType(value) && !isResult) {
            setPreviousType(formData.type);
            updateFormField("type", value);
            setDefining(true);
            return;
        }
        updateFormField("type", value);
    };
    const closeModal = () => {
        setDefining(false);
        // Without dependents it isn't a result term yet.
        if (previousType !== null && !definition.dependents.length) updateFormField("type", previousType);
        setPreviousType(null);
    };
    const aggregationLabel = (value: string) => optionLabel(RELATION_AGGREGATION_OPTIONS, value);
    const weighted = weightedAttributes(definition.attributes);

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
                            onChange={(value) => updateFormField("term_id", onlyDigits(value))}
                            inputMode="numeric"
                            placeholder="Ej. 1"
                            disabled={isEdit}
                            hint={isEdit ? "No se puede modificar." : "Numérica, única en el ciclo y nivel."}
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
                            onChange={changeType}
                            hint={isResult ? "Se calcula de sus periodos dependientes; no se captura." : "Se captura."}
                        />
                        <SelectField
                            label="Estado"
                            value={formData.status}
                            options={TERM_STATUS_OPTIONS}
                            onChange={text("status")}
                        />
                    </div>
                </FormSection>

                {isResult && (
                    <FormSection title="Periodos dependientes">
                        {!canDefine ? (
                            <p className="text-base-content/60 text-sm">
                                Selecciona el ciclo y el nivel para elegir de qué periodos se calcula.
                            </p>
                        ) : definition.dependents.length === 0 ? (
                            <p className="text-warning text-sm">Aún no tiene periodos dependientes.</p>
                        ) : (
                            <div className="space-y-2">
                                <p className="text-sm">
                                    Se calcula de sus dependientes ·{" "}
                                    {describeRules(definition.attributes, aggregationLabel)}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {definition.dependents.map((dependent) => (
                                        <span key={dependent.term_id} className="badge badge-outline gap-1">
                                            <span className="font-mono">{dependent.term_id}</span>
                                            {dependent.description}
                                            {weighted.map(({ key }) => (
                                                <span key={key} className="text-base-content/60">
                                                    · {dependent.weights[key] || 0}%
                                                </span>
                                            ))}
                                            {dependent.newTerm && <span className="text-info text-xs">(nuevo)</span>}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                        <button
                            type="button"
                            className="btn btn-outline btn-sm mt-3"
                            disabled={!canDefine}
                            onClick={() => setDefining(true)}>
                            <span className="iconify lucide--git-merge size-4"></span>
                            Definir periodos dependientes
                        </button>
                    </FormSection>
                )}
                {!isResult && savedDefinition.dependents.length > 0 && (
                    <div className="alert alert-warning mt-4 text-sm">
                        <span className="iconify lucide--triangle-alert size-5"></span>
                        Este periodo se calcula de {savedDefinition.dependents.length}{" "}
                        {savedDefinition.dependents.length === 1 ? "periodo" : "periodos"}: al guardarlo con otro tipo
                        dejará de calcularse y se quitarán sus dependientes.
                    </div>
                )}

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

                <SubTermsModal
                    isOpen={defining && canDefine}
                    definition={definition}
                    candidates={candidates}
                    candidatesLoading={candidatesLoading}
                    newTermDefaults={{
                        type: "ORDINARIO",
                        opening_time: formData.opening_time,
                        closing_time: formData.closing_time,
                        publication_time: formData.publication_time,
                    }}
                    onClose={closeModal}
                    onApply={(next) => {
                        setDefinition(next);
                        setDefining(false);
                        setPreviousType(null);
                    }}
                />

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
