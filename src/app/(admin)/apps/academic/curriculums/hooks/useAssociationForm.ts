import { useEffect, useMemo, useState } from "react";

import {
    CurriculumSubjectRead,
    CurriculumSubjectRelationData,
    GradeAttributeKey,
} from "@/interfaces/ICurriculumSubject";
import { SubjectRead } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { associateChildSubject, updateChildRelationship } from "@/services/curriculumSubject.service";
import { getSubjects } from "@/services/subject.service";

import {
    AttributeState,
    AttributesState,
    defaultAttributes,
    emptyAttributes,
    fromRelation,
    siblingWeights,
    toRelationPayload,
    validateAttributes,
    validateWeightTotals,
} from "../../lib/relationAttributes";
import { associationTypeFor } from "../constants";

export type AssociationTarget =
    | { mode: "create"; parent: CurriculumSubjectRead }
    | {
          mode: "edit";
          parent: CurriculumSubjectRead;
          child: CurriculumSubjectRead;
          relation: CurriculumSubjectRelationData;
      };

interface Options {
    curriculumId: string;
    academicStageId?: string;
    nodes: CurriculumSubjectRead[];
    onSaved: () => void;
}

export const useAssociationForm = (
    target: AssociationTarget | null,
    { curriculumId, academicStageId, nodes, onSaved }: Options,
) => {
    const [childSubjectId, setChildSubjectId] = useState("");
    const [attributes, setAttributes] = useState<AttributesState>(emptyAttributes);
    const [catalogSubjects, setCatalogSubjects] = useState<SubjectRead[]>([]);
    const [catalogLoading, setCatalogLoading] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    // Reset the form each time the modal opens for a new target.
    useEffect(() => {
        if (!target) return;
        setSaveError(null);
        if (target.mode === "edit") {
            setChildSubjectId(target.child.subject_id);
            setAttributes(fromRelation(target.relation));
        } else {
            // New children start with the same settings as their siblings.
            const sibling = target.parent.child_curriculum_subjects?.[0]?.relationship_data;
            setChildSubjectId("");
            setAttributes(sibling ? fromRelation(sibling) : defaultAttributes());
        }
    }, [target]);

    useEffect(() => {
        if (target?.mode !== "create" || catalogSubjects.length > 0) return;
        const load = async () => {
            try {
                setCatalogLoading(true);
                const { schoolId } = getOrgConfig();
                const data = await getSubjects({ schoolId, page: 1, perPage: 2000, academicStageId });
                setCatalogSubjects(data.data.sort((a, b) => a.subject_id.localeCompare(b.subject_id)));
            } catch (err) {
                setSaveError(getApiErrorMessage(err, "Error al cargar las materias"));
            } finally {
                setCatalogLoading(false);
            }
        };
        load();
    }, [target, academicStageId, catalogSubjects.length]);

    // A subject can't be its own ancestor and can only have one parent.
    const childOptions = useMemo(() => {
        if (target?.mode !== "create") return [];
        const parentOf = new Map<string, string>();
        nodes.forEach((node) =>
            node.child_curriculum_subjects?.forEach((child) =>
                parentOf.set(child.child_curriculum_subject.subject_id, node.subject_id),
            ),
        );
        const blocked = new Set<string>(parentOf.keys());
        for (let id: string | undefined = target.parent.subject_id; id; id = parentOf.get(id)) blocked.add(id);
        return catalogSubjects
            .filter((subject) => !blocked.has(subject.subject_id))
            .map((subject) => ({
                value: subject.subject_id,
                label: `${subject.subject_id} — ${subject.subject_name}`,
            }));
    }, [target, nodes, catalogSubjects]);

    // The child's type (in the plan, or in the catalog when it isn't yet) sets
    // the association type.
    const associationType = useMemo(() => {
        if (target?.mode === "edit") return associationTypeFor(target.child.curriculum_subject_type);
        if (!childSubjectId) return null;
        const inPlan = nodes.find((node) => node.subject_id === childSubjectId);
        const inCatalog = catalogSubjects.find((subject) => subject.subject_id === childSubjectId);
        return associationTypeFor(inPlan?.curriculum_subject_type ?? inCatalog?.subject_type);
    }, [target, childSubjectId, nodes, catalogSubjects]);

    const updateAttribute = (key: GradeAttributeKey, patch: Partial<AttributeState>) =>
        setAttributes((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

    // Weights of the parent's other children (the edited one excluded).
    const weightsUsed = useMemo(
        () =>
            siblingWeights(
                (target?.parent.child_curriculum_subjects ?? [])
                    .filter(
                        (child) =>
                            target?.mode !== "edit" ||
                            child.child_curriculum_subject.subject_id !== target.child.subject_id,
                    )
                    .map((child) => child.relationship_data),
            ),
        [target],
    );

    const validate = (): string | null => {
        if (!childSubjectId) return "Selecciona la sub-materia";
        return validateAttributes(attributes) ?? validateWeightTotals(attributes, weightsUsed);
    };

    const handleSave = async () => {
        if (!target) return;
        try {
            setSaveLoading(true);
            setSaveError(null);
            const validationError = validate();
            if (validationError) {
                setSaveError(validationError);
                return;
            }
            const payload = toRelationPayload(associationType ?? associationTypeFor(null), attributes);
            const { schoolId } = getOrgConfig();
            const args = { schoolId, curriculumId, subjectId: target.parent.subject_id, childSubjectId, payload };
            if (target.mode === "edit") await updateChildRelationship(args);
            else await associateChildSubject(args);
            onSaved();
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar la asociación"));
        } finally {
            setSaveLoading(false);
        }
    };

    return {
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
    };
};
