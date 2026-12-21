"use client";

import { useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { TermKey } from "@/interfaces/ITerm";

import { ErrorAlert, FieldShell, FormSection, SelectField, TextField } from "../components/FormFields";
import { RELATION_AGGREGATION_OPTIONS } from "../curriculums/constants";
import { FormulaRecalcModal } from "../formulas/components/FormulaRecalcModal";
import { FORMULAS_PATH, formulaCreatePath } from "../formulas/constants";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import { useAcademicYearOptions } from "../hooks/useCoreGroups";
import { SubTermsModal } from "./components/SubTermsModal";
import { TermExtensions } from "./components/TermExtensions";
import { TermFilter } from "./components/TermFilter";
import {
    CALCULATION_MODE_OPTIONS,
    TERM_DATE_STATUS,
    TERM_TYPE_OPTIONS,
    fromDateTimeInput,
    isCalculatedType,
    onlyDigits,
    optionLabel,
    termDateStatus,
    termsListPath,
} from "./constants";
import { TermFormData, useTermForm } from "./hooks";
import { activeAttributes, weightSum, weightedAttributes } from "./lib/subTerms";

interface TermFormPageProps {
    termKey?: TermKey;
    initialYear?: string;
    initialStage?: string;
    initialCampus?: string;
}

export default function TermFormPage({ termKey, initialYear, initialStage, initialCampus }: TermFormPageProps) {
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
        ownCampuses,
        byFormula,
        formulas,
        reloadFormulas,
        recalc,
        runRecalc,
        finishRecalc,
    } = useTermForm(termKey, initialYear, initialStage, initialCampus);
    // The definition modal; `previousType`: the type to go back to when the
    // first definition is cancelled.
    const [defining, setDefining] = useState(false);
    const [previousType, setPreviousType] = useState<string | null>(null);
    const { stages, programs, modalities } = useAcademicOptions();
    const { years } = useAcademicYearOptions({ keep: formData.academic_year_id });
    const campuses = useCampusSelection();
    // The campus is asked only when there are several and the stage doesn't
    // say it (each stage in a single campus).
    const askCampus = campuses.options.length > 1 && !campuses.byStage && !campuses.loading;
    // a term is general or of a campus with terms of its own (see useTermForm)
    const campusOptions = useMemo(
        () =>
            campuses.options.filter(
                (option) => ownCampuses.includes(option.value) || option.value === formData.campus_id,
            ),
        [campuses.options, ownCampuses, formData.campus_id],
    );
    // When the stage says the campus, a new term is that campus's if it has
    // terms of its own for the year and stage (the general ones don't apply
    // there), else general (it takes them).
    const { byStage, campusOfStage } = campuses;
    useEffect(() => {
        if (isEdit || !byStage || candidatesLoading || !formData.academic_stage_id) return;
        const stageCampus = campusOfStage(formData.academic_stage_id);
        const wanted = stageCampus && ownCampuses.includes(stageCampus) ? stageCampus : "";
        if (formData.campus_id !== wanted) updateFormField("campus_id", wanted);
    }, [
        isEdit,
        byStage,
        campusOfStage,
        candidatesLoading,
        ownCampuses,
        formData.academic_stage_id,
        formData.campus_id,
        updateFormField,
    ]);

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
        // In formula mode there are no dependents to define.
        if (isCalculatedType(value) && !isResult && formData.calculation_mode !== "FORMULA") {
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
    const useFormula = () => {
        updateFormField("calculation_mode", "FORMULA");
        setDefining(false);
        setPreviousType(null);
    };
    const formulaOptions = formulas.map((formula) => ({
        value: formula.formula_id,
        label: `${formula.formula_id} · ${formula.name}`,
    }));
    const selectedFormula = formulas.find((formula) => formula.formula_id === formData.formula_id);
    const aggregationLabel = (value: string) => optionLabel(RELATION_AGGREGATION_OPTIONS, value);
    const weighted = weightedAttributes(definition.attributes);
    // open or closed by its dates alone (as they're being edited)
    const dateStatus =
        TERM_DATE_STATUS[
            termDateStatus(fromDateTimeInput(formData.opening_time), fromDateTimeInput(formData.closing_time))
        ];

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <div className="flex justify-end">
                    <Link href={backPath} className="btn btn-ghost">
                        <span className="iconify lucide--arrow-left size-4"></span>
                        Regresar
                    </Link>
                </div>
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
                        <TextField
                            label="Clave"
                            value={formData.term_id}
                            onChange={(value) => {
                                const termId = onlyDigits(value);
                                // The description follows the key until it is typed apart.
                                if (!formData.description || formData.description === formData.term_id)
                                    updateFormField("description", termId);
                                updateFormField("term_id", termId);
                            }}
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
                    </div>
                    {/* where it applies: the stage and, optionally, a program and modality of it */}
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
                        <SelectField
                            label="Nivel académico"
                            value={formData.academic_stage_id}
                            options={stages}
                            onChange={text("academic_stage_id")}
                            placeholder="Selecciona un nivel"
                            disabled={isEdit}
                            hint={lockedHint}
                        />
                        {askCampus && (
                            <SelectField
                                label="Plantel"
                                value={formData.campus_id}
                                options={campusOptions}
                                onChange={text("campus_id")}
                                placeholder="General (todos los planteles)"
                                disabled={isEdit || !formData.academic_stage_id}
                                hint={
                                    isEdit
                                        ? lockedHint
                                        : "General: lo toman los planteles sin periodos propios del nivel y ciclo."
                                }
                            />
                        )}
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
                            hint={
                                byFormula
                                    ? "Se calcula con una fórmula; no se captura."
                                    : isResult
                                      ? "Se calcula de sus periodos dependientes; no se captura."
                                      : "Se captura."
                            }
                        />
                        {isResult && (
                            <SelectField
                                label="Cálculo"
                                value={formData.calculation_mode === "FORMULA" ? "FORMULA" : ""}
                                options={CALCULATION_MODE_OPTIONS}
                                onChange={(value) =>
                                    updateFormField("calculation_mode", value === "FORMULA" ? "FORMULA" : "SUBPERIODOS")
                                }
                                placeholder="De sus periodos dependientes"
                            />
                        )}
                        <FieldShell label="Estado" hint="Según sus fechas de apertura y cierre.">
                            <div className="flex h-10 items-center">
                                <span className={`badge badge-soft ${dateStatus.badge}`}>{dateStatus.label}</span>
                            </div>
                        </FieldShell>
                    </div>
                </FormSection>

                {byFormula && (
                    <FormSection title="Fórmula">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                            <SelectField
                                label="Fórmula del catálogo"
                                value={formData.formula_id}
                                options={formulaOptions}
                                onChange={text("formula_id")}
                                placeholder={formulas.length ? "Selecciona una fórmula" : "No hay fórmulas"}
                                className="md:col-span-2"
                                hint="Sus periodos dependientes son los que la fórmula lee del curso."
                            />
                            <div className="flex items-end gap-2 pb-6 md:col-span-2">
                                <Link href={FORMULAS_PATH} className="btn btn-ghost btn-sm" target="_blank">
                                    <span className="iconify lucide--sigma size-4"></span>
                                    Catálogo de fórmulas
                                </Link>
                                <Link href={formulaCreatePath()} className="btn btn-ghost btn-sm" target="_blank">
                                    <span className="iconify lucide--plus size-4"></span>
                                    Nueva fórmula
                                </Link>
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    title="Volver a cargar las fórmulas del catálogo"
                                    onClick={reloadFormulas}>
                                    <span className="iconify lucide--refresh-cw size-4"></span>
                                </button>
                            </div>
                        </div>
                        {selectedFormula && (
                            <div className="mt-3">
                                {selectedFormula.description && (
                                    <p className="text-base-content/70 mb-1 text-sm">{selectedFormula.description}</p>
                                )}
                                <pre className="bg-base-200 rounded-box overflow-x-auto p-3 font-mono text-xs leading-5">
                                    {selectedFormula.expression}
                                </pre>
                            </div>
                        )}
                    </FormSection>
                )}

                {isResult && !byFormula && (
                    <FormSection title="Periodos dependientes">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                            <div className="md:col-span-2">
                                {!canDefine ? (
                                    <p className="text-base-content/60 text-sm">
                                        Selecciona el ciclo y el nivel para elegir de qué periodos se calcula.
                                    </p>
                                ) : definition.dependents.length === 0 ? (
                                    <p className="text-warning text-sm">Aún no tiene periodos dependientes.</p>
                                ) : (
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-center gap-2 text-sm">
                                            <span className="text-base-content/70">
                                                Se calcula de {definition.dependents.length}{" "}
                                                {definition.dependents.length === 1 ? "periodo" : "periodos"}:
                                            </span>
                                            {activeAttributes(definition.attributes).map(({ key, label }) => (
                                                <span key={key} className="badge badge-ghost">
                                                    {label}:{" "}
                                                    {aggregationLabel(
                                                        definition.attributes[key].aggregation_type,
                                                    ).toLowerCase()}
                                                </span>
                                            ))}
                                        </div>
                                        <div className="border-base-300 rounded-box overflow-x-auto border">
                                            <table className="table-sm table">
                                                <thead>
                                                    <tr>
                                                        <th className="w-24">Clave</th>
                                                        <th>Descripción</th>
                                                        <th>Tipo</th>
                                                        {weighted.map(({ key, label }) => (
                                                            <th key={key} className="text-right">
                                                                Ponderación {label.toLowerCase()}
                                                            </th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {definition.dependents.map((dependent) => (
                                                        <tr key={dependent.term_id}>
                                                            <td className="font-mono">{dependent.term_id}</td>
                                                            <td>
                                                                {dependent.description || (
                                                                    <span className="text-base-content/50">
                                                                        Sin descripción
                                                                    </span>
                                                                )}
                                                                {dependent.newTerm && (
                                                                    <span className="badge badge-info badge-sm ml-2">
                                                                        Se creará al guardar
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="text-base-content/70">
                                                                {optionLabel(
                                                                    TERM_TYPE_OPTIONS,
                                                                    dependent.newTerm?.type ?? dependent.type,
                                                                )}
                                                            </td>
                                                            {weighted.map(({ key }) => (
                                                                <td key={key} className="text-right tabular-nums">
                                                                    {Number(dependent.weights[key]) || 0}%
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                                {weighted.length > 0 && (
                                                    <tfoot>
                                                        <tr>
                                                            <td colSpan={3} className="text-right">
                                                                Total
                                                            </td>
                                                            {weighted.map(({ key }) => (
                                                                <td key={key} className="text-right tabular-nums">
                                                                    {+weightSum(definition, key).toFixed(2)}%
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    </tfoot>
                                                )}
                                            </table>
                                        </div>
                                    </div>
                                )}
                                <button
                                    type="button"
                                    className="btn btn-outline btn-sm mt-3 w-full"
                                    disabled={!canDefine}
                                    onClick={() => setDefining(true)}>
                                    <span className="iconify lucide--git-merge size-4"></span>
                                    Definir periodos dependientes
                                </button>
                            </div>
                        </div>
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
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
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
                    </div>
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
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

                {isEdit && termKey && (
                    <TermExtensions termKey={termKey} closingTime={fromDateTimeInput(formData.closing_time)} />
                )}

                <TermFilter
                    isFiltered={formData.is_filtered}
                    condition={formData.filter_condition}
                    formula={formData.filter_formula}
                    onFilteredChange={flag("is_filtered")}
                    onConditionChange={text("filter_condition")}
                    onFormulaChange={text("filter_formula")}
                />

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
                    onUseFormula={useFormula}
                />

                <FormulaRecalcModal recalc={recalc} onRecalc={runRecalc} onFinish={finishRecalc} />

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
