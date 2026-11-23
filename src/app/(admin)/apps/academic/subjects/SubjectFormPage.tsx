"use client";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";

import { SelectOption, useAcademicOptions, withCurrentValue } from "../hooks/useAcademicOptions";
import { SUBJECT_TYPE_OPTIONS } from "./constants";
import { SubjectFormData, useSubjectForm } from "./hooks";

interface SubjectFormPageProps {
    subjectId?: string;
}

interface SelectFieldProps {
    label: string;
    value: string;
    options: SelectOption[];
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    hint?: string;
}

const SelectField = ({
    label,
    value,
    options,
    onChange,
    placeholder = "Sin asignar",
    disabled,
    hint,
}: SelectFieldProps) => (
    <div className="form-control">
        <label className="label">
            <span className="label-text">{label}</span>
        </label>
        <select
            className="select select-bordered w-full"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}>
            <option value="">{placeholder}</option>
            {withCurrentValue(options, value).map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
        {hint && <span className="text-base-content/60 mt-1 text-xs">{hint}</span>}
    </div>
);

export default function SubjectFormPage({ subjectId }: SubjectFormPageProps) {
    const { formData, updateFormField, loading, saveLoading, error, saveError, handleSave } = useSubjectForm(subjectId);
    const { stages, academies, categories, departments, faculties, loading: optionsLoading } = useAcademicOptions();
    const isEdit = !!subjectId;

    const field =
        <K extends keyof SubjectFormData>(key: K) =>
        (value: string) =>
            updateFormField(key, value as SubjectFormData[K]);

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando materia..." />
            </div>
        );
    }

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                {error && (
                    <div className="alert alert-error mb-4">
                        <span className="iconify lucide--alert-circle size-6"></span>
                        <div>{error}</div>
                    </div>
                )}
                {saveError && (
                    <div className="alert alert-error mb-4">
                        <span className="iconify lucide--alert-circle size-6"></span>
                        <div>{saveError}</div>
                    </div>
                )}

                <h3 className="text-base-content/70 mb-2 text-sm font-semibold uppercase">Datos generales</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="form-control">
                        <label className="label">
                            <span className="label-text">Clave</span>
                        </label>
                        <input
                            type="text"
                            className="input input-bordered w-full"
                            value={formData.subject_id}
                            onChange={(e) => updateFormField("subject_id", e.target.value)}
                            placeholder="Ej. PROG"
                            disabled={isEdit}
                        />
                        {isEdit && (
                            <span className="text-base-content/60 mt-1 text-xs">La clave no se puede modificar.</span>
                        )}
                    </div>

                    <div className="form-control md:col-span-2">
                        <label className="label">
                            <span className="label-text">Nombre</span>
                        </label>
                        <input
                            type="text"
                            className="input input-bordered w-full"
                            value={formData.subject_name}
                            onChange={(e) => updateFormField("subject_name", e.target.value)}
                            placeholder="Ej. Programación Orientada a Objetos"
                        />
                    </div>

                    <div className="form-control">
                        <label className="label">
                            <span className="label-text">Etiqueta</span>
                        </label>
                        <input
                            type="text"
                            className="input input-bordered w-full"
                            value={formData.label}
                            onChange={(e) => updateFormField("label", e.target.value)}
                            placeholder="Nombre corto (opcional)"
                        />
                    </div>

                    <SelectField
                        label="Tipo de materia"
                        value={formData.subject_type}
                        options={SUBJECT_TYPE_OPTIONS}
                        onChange={field("subject_type")}
                        placeholder="Selecciona un tipo"
                    />

                    <SelectField
                        label="Nivel académico"
                        value={formData.academic_stage_id}
                        options={stages}
                        onChange={field("academic_stage_id")}
                        placeholder="Selecciona un nivel"
                        disabled={isEdit}
                        hint={isEdit ? "El nivel no se puede modificar." : undefined}
                    />
                </div>

                <h3 className="text-base-content/70 mt-6 mb-2 text-sm font-semibold uppercase">Clasificación</h3>
                {optionsLoading ? (
                    <div className="flex justify-center py-6">
                        <span className="loading loading-spinner loading-sm"></span>
                    </div>
                ) : (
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
                )}

                <div className="mt-6 flex justify-end gap-2">
                    <Link href="/apps/academic/subjects" className="btn btn-ghost">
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
