"use client";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";

import { CheckboxField, ErrorAlert, FormSection, SelectField, TextField } from "../components/FormFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { SUBJECT_TYPE_OPTIONS } from "../subjects/constants";
import { CURRICULUM_SUBJECT_AREA_OPTIONS, SUBJECT_AGGREGATION_OPTIONS } from "./constants";
import { CurriculumSubjectFormData, useCurriculumSubjectForm } from "./hooks";

interface CurriculumSubjectFormPageProps {
    curriculumId: string;
    subjectId?: string;
}

export default function CurriculumSubjectFormPage({ curriculumId, subjectId }: CurriculumSubjectFormPageProps) {
    const {
        formData,
        updateFormField,
        selectSubject,
        subjectOptions,
        curriculum,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
        backPath,
    } = useCurriculumSubjectForm(curriculumId, subjectId);
    const { academies, categories, departments, faculties, stageLabel } = useAcademicOptions();
    const isEdit = !!subjectId;

    const field =
        <K extends keyof CurriculumSubjectFormData>(key: K) =>
        (value: string) =>
            updateFormField(key, value as CurriculumSubjectFormData[K]);

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando materia del plan..." />
            </div>
        );
    }

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                {curriculum && (
                    <p className="text-base-content/70 mb-2 text-sm">
                        Plan de estudios: <span className="font-medium">{curriculum.curriculum_name}</span> ·{" "}
                        {stageLabel(curriculum.academic_stage_id)}
                    </p>
                )}
                <ErrorAlert message={error} />
                <ErrorAlert message={saveError} />

                <FormSection title="Materia">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        {isEdit ? (
                            <TextField
                                label="Clave"
                                value={formData.subject_id}
                                onChange={() => {}}
                                disabled
                                hint="La materia no se puede cambiar."
                            />
                        ) : (
                            <SelectField
                                label="Materia del catálogo"
                                value={formData.subject_id}
                                options={subjectOptions}
                                onChange={selectSubject}
                                placeholder={
                                    subjectOptions.length === 0
                                        ? "No hay materias disponibles"
                                        : "Selecciona una materia"
                                }
                                hint="Materias del nivel que aún no están en el plan."
                            />
                        )}
                        <TextField
                            label="Nombre en el plan"
                            value={formData.subject_name}
                            onChange={field("subject_name")}
                            className="md:col-span-2"
                        />
                        <TextField label="Etiqueta" value={formData.label} onChange={field("label")} />
                        <SelectField
                            label="Tipo"
                            value={formData.curriculum_subject_type}
                            options={SUBJECT_TYPE_OPTIONS}
                            onChange={field("curriculum_subject_type")}
                            placeholder="Selecciona un tipo"
                        />
                        <SelectField
                            label="Área"
                            value={formData.curriculum_subject_area}
                            options={CURRICULUM_SUBJECT_AREA_OPTIONS}
                            onChange={field("curriculum_subject_area")}
                            placeholder="Selecciona un área"
                        />
                    </div>
                </FormSection>

                <FormSection title="Ubicación y valor">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <TextField
                            label="Grado"
                            value={formData.program_year_id}
                            onChange={field("program_year_id")}
                            placeholder="Ej. 3"
                        />
                        <TextField
                            label="Secuencia"
                            type="number"
                            step="1"
                            value={formData.sequence}
                            onChange={field("sequence")}
                            hint="Orden dentro del grado."
                        />
                        <TextField
                            label="Créditos"
                            type="number"
                            step="0.5"
                            value={formData.credits}
                            onChange={field("credits")}
                        />
                        <TextField
                            label="Horas totales"
                            type="number"
                            step="1"
                            value={formData.total_hours}
                            onChange={field("total_hours")}
                        />
                    </div>
                </FormSection>

                <FormSection title="Calificación">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <SelectField
                            label="Tipo de agregación"
                            value={formData.aggregation_type}
                            options={SUBJECT_AGGREGATION_OPTIONS}
                            onChange={field("aggregation_type")}
                            placeholder="Selecciona un tipo"
                        />
                        <TextField
                            label="Modo de recuperación"
                            value={formData.recovery_mode}
                            onChange={field("recovery_mode")}
                        />
                        <TextField
                            label="Modo de la materia"
                            value={formData.curriculum_subject_mode}
                            onChange={field("curriculum_subject_mode")}
                        />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-8">
                        <CheckboxField
                            label="Cuenta en el promedio"
                            checked={formData.in_aggregation}
                            onChange={(checked) => updateFormField("in_aggregation", checked)}
                        />
                        <CheckboxField
                            label="Materia principal (raíz)"
                            checked={formData.is_root}
                            onChange={(checked) => updateFormField("is_root", checked)}
                        />
                    </div>
                </FormSection>

                <FormSection title="Clasificación">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <SelectField
                            label="Departamento"
                            value={formData.department_id}
                            options={departments}
                            onChange={field("department_id")}
                        />
                        <SelectField
                            label="Categoría"
                            value={formData.category_id}
                            options={categories}
                            onChange={field("category_id")}
                        />
                        <SelectField
                            label="Academia"
                            value={formData.academy_id}
                            options={academies}
                            onChange={field("academy_id")}
                        />
                        <SelectField
                            label="Facultad"
                            value={formData.faculty_id}
                            options={faculties}
                            onChange={field("faculty_id")}
                        />
                    </div>
                </FormSection>

                <FormSection title="Certificado y registro oficial">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <TextField label="Clave oficial" value={formData.official_id} onChange={field("official_id")} />
                        <TextField
                            label="Nombre oficial"
                            value={formData.official_name}
                            onChange={field("official_name")}
                        />
                        <TextField
                            label="Materia en certificado"
                            value={formData.certificate_subject_id}
                            onChange={field("certificate_subject_id")}
                        />
                        <TextField
                            label="Tipo en certificado"
                            value={formData.certificate_subject_type_id}
                            onChange={field("certificate_subject_type_id")}
                        />
                    </div>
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
                            "Agregar al plan"
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
