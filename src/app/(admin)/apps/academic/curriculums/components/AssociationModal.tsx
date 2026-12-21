"use client";

import { CurriculumSubjectRead } from "@/interfaces/ICurriculumSubject";

import { ErrorAlert, SelectField } from "../../components/FormFields";
import { RelationAttributesEditor } from "../../components/RelationAttributesEditor";
import { AssociationTarget, useAssociationForm } from "../hooks";

interface AssociationModalProps {
    target: AssociationTarget | null;
    curriculumId: string;
    academicStageId?: string;
    nodes: CurriculumSubjectRead[];
    onClose: () => void;
    onSaved: () => void;
}

// Adds a sub-subject under a curriculum subject, or edits how an existing
// child's grades roll up into its parent.
export function AssociationModal({
    target,
    curriculumId,
    academicStageId,
    nodes,
    onClose,
    onSaved,
}: AssociationModalProps) {
    const {
        childSubjectId,
        setChildSubjectId,
        childOptions,
        catalogLoading,
        attributes,
        updateAttribute,
        weightsUsed,
        saveLoading,
        saveError,
        handleSave,
    } = useAssociationForm(target, { curriculumId, academicStageId, nodes, onSaved });

    if (!target) return null;
    const isEdit = target.mode === "edit";

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-2xl">
                <h3 className="text-lg font-bold">{isEdit ? "Editar asociación" : "Agregar sub-materia"}</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    Materia padre:{" "}
                    <span className="font-medium">
                        {target.parent.subject_id} — {target.parent.subject_name}
                    </span>
                </p>

                <div className="mt-4">
                    <ErrorAlert message={saveError} />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {isEdit ? (
                        <div className="form-control">
                            <label className="label">
                                <span className="label-text">Sub-materia</span>
                            </label>
                            <div className="input input-bordered flex w-full items-center">
                                {target.child.subject_id} — {target.child.subject_name}
                            </div>
                        </div>
                    ) : (
                        <SelectField
                            label="Sub-materia"
                            value={childSubjectId}
                            options={childOptions}
                            onChange={setChildSubjectId}
                            placeholder={catalogLoading ? "Cargando materias..." : "Selecciona una materia"}
                            disabled={catalogLoading}
                            hint="Si la materia no está en el plan, se agrega con el grado y área de la materia padre."
                        />
                    )}
                </div>

                <h4 className="text-base-content/70 mt-6 mb-2 text-sm font-semibold uppercase">
                    Cómo se agregan las calificaciones
                </h4>
                <RelationAttributesEditor
                    attributes={attributes}
                    onChange={updateAttribute}
                    weightsUsed={weightsUsed}
                />

                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onClose} disabled={saveLoading}>
                        Cancelar
                    </button>
                    <button className="btn btn-primary" onClick={handleSave} disabled={saveLoading}>
                        {saveLoading ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : isEdit ? (
                            "Actualizar"
                        ) : (
                            "Agregar"
                        )}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saveLoading && onClose()}></div>
        </div>
    );
}
