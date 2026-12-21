"use client";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";

import { ErrorAlert, FormSection, SelectField, TextField } from "../components/FormFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { formatDateTime } from "../lib/format";
import { CurriculumGradeConfig } from "./components/CurriculumGradeConfig";
import { CURRICULUM_STATUS_OPTIONS } from "./constants";
import { CurriculumFormData, useCurriculumForm } from "./hooks";

interface CurriculumFormPageProps {
    curriculumId?: string;
}

export default function CurriculumFormPage({ curriculumId }: CurriculumFormPageProps) {
    const { formData, updateFormField, original, loading, saveLoading, error, saveError, handleSave, cancelPath } =
        useCurriculumForm(curriculumId);
    const { stages, programs, modalities } = useAcademicOptions();
    const isEdit = !!curriculumId;

    const field =
        <K extends keyof CurriculumFormData>(key: K) =>
        (value: string) =>
            updateFormField(key, value as CurriculumFormData[K]);

    // Programs/modalities come from the core API; without it the stored
    // keys still show (withCurrentValue) but nothing new can be picked.
    const stagePrograms = programs.filter(
        (program) => !formData.academic_stage_id || program.stageKey === formData.academic_stage_id,
    );
    const programModalities = modalities.filter(
        (modality) => !formData.academic_program_id || modality.programKey === formData.academic_program_id,
    );

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando plan de estudios..." />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="card bg-base-100 shadow-lg">
                <div className="card-body">
                    <ErrorAlert message={error} />
                    <ErrorAlert message={saveError} />

                    <FormSection title="Datos generales">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <TextField
                                label="Clave"
                                value={formData.curriculum_id}
                                onChange={field("curriculum_id")}
                                placeholder="Ej. 13"
                                disabled={isEdit}
                                hint={isEdit ? "La clave no se puede modificar." : undefined}
                            />
                            <TextField
                                label="Nombre"
                                value={formData.curriculum_name}
                                onChange={field("curriculum_name")}
                                placeholder="Ej. PLAN DE ESTUDIO PRIMARIA 2026"
                                className="md:col-span-2"
                            />
                            <SelectField
                                label="Nivel académico"
                                value={formData.academic_stage_id}
                                options={stages}
                                onChange={field("academic_stage_id")}
                                placeholder="Selecciona un nivel"
                            />
                            <SelectField
                                label="Programa académico"
                                value={formData.academic_program_id}
                                options={stagePrograms}
                                onChange={field("academic_program_id")}
                                hint={
                                    programs.length === 0
                                        ? "No hay programas disponibles."
                                        : formData.academic_stage_id && stagePrograms.length === 0
                                          ? "El nivel no tiene programas."
                                          : undefined
                                }
                            />
                            <SelectField
                                label="Modalidad"
                                value={formData.academic_modality_id}
                                options={programModalities}
                                onChange={field("academic_modality_id")}
                                hint={programModalities.length === 0 ? "No hay modalidades registradas." : undefined}
                            />
                            <SelectField
                                label="Estado"
                                value={formData.status}
                                options={CURRICULUM_STATUS_OPTIONS}
                                onChange={field("status")}
                            />
                            <TextField
                                label="Fecha de vigencia"
                                type="date"
                                value={formData.effective_date}
                                onChange={field("effective_date")}
                            />
                        </div>
                    </FormSection>

                    <FormSection title="Créditos y materias">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                            <TextField
                                label="Créditos obligatorios"
                                type="number"
                                value={formData.required_credits}
                                onChange={field("required_credits")}
                            />
                            <TextField
                                label="Créditos optativos"
                                type="number"
                                value={formData.elective_credits}
                                onChange={field("elective_credits")}
                            />
                            <TextField
                                label="Materias obligatorias"
                                type="number"
                                step="1"
                                value={formData.required_subjects}
                                onChange={field("required_subjects")}
                            />
                            <TextField
                                label="Materias optativas"
                                type="number"
                                step="1"
                                value={formData.elective_subjects}
                                onChange={field("elective_subjects")}
                            />
                        </div>
                    </FormSection>

                    {!isEdit && (
                        <FormSection title="Calificaciones">
                            <p className="text-base-content/60 text-sm">
                                El plan hereda la configuración de calificaciones general de su nivel (escala, captura,
                                redondeo). Después de guardarlo podrás consultarla y personalizarla para este plan.
                            </p>
                        </FormSection>
                    )}

                    <FormSection title="Registro oficial">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <TextField
                                label="Clave oficial"
                                value={formData.official_code}
                                onChange={field("official_code")}
                            />
                            <TextField
                                label="Fecha oficial"
                                value={formData.official_date}
                                onChange={field("official_date")}
                                placeholder="AAAA-MM-DD"
                            />
                            <TextField
                                label="Número de registro"
                                value={formData.official_number_key}
                                onChange={field("official_number_key")}
                            />
                            <TextField
                                label="Clave de certificado"
                                value={formData.official_certificate_code}
                                onChange={field("official_certificate_code")}
                            />
                            <TextField
                                label="Programa oficial"
                                value={formData.official_program_id}
                                onChange={field("official_program_id")}
                            />
                        </div>
                    </FormSection>

                    {isEdit && original && (
                        <p className="text-base-content/60 mt-6 text-xs">
                            Creado por {original.created_by || "—"} · {formatDateTime(original.created)} — Modificado
                            por {original.modified_by || "—"} · {formatDateTime(original.modified)}
                        </p>
                    )}

                    <div className="mt-6 flex justify-end gap-2">
                        <Link href={cancelPath} className="btn btn-ghost">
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
            {isEdit && curriculumId && <CurriculumGradeConfig curriculumId={curriculumId} />}
        </div>
    );
}
