import { useEffect, useMemo, useState } from "react";

import {
    CurriculumSubjectRead,
    CurriculumSubjectRelationData,
    GradeAttributeKey,
    RelationshipPayload,
} from "@/interfaces/ICurriculumSubject";
import { SubjectRead } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { associateChildSubject, updateChildRelationship } from "@/services/curriculumSubject.service";
import { getSubjects } from "@/services/subject.service";

import { GRADE_ATTRIBUTES } from "../constants";

export type AssociationTarget =
    | { mode: "create"; parent: CurriculumSubjectRead }
    | {
          mode: "edit";
          parent: CurriculumSubjectRead;
          child: CurriculumSubjectRead;
          relation: CurriculumSubjectRelationData;
      };

export interface AttributeState {
    active: boolean;
    aggregation_type: string;
    weight: string;
}

type AttributesState = Record<GradeAttributeKey, AttributeState>;

const emptyAttributes = (): AttributesState =>
    Object.fromEntries(
        GRADE_ATTRIBUTES.map(({ key }) => [key, { active: false, aggregation_type: "AVG", weight: "0" }]),
    ) as AttributesState;

// The API returns the relationship as parallel lists.
const fromRelation = (relation?: CurriculumSubjectRelationData | null): AttributesState => {
    const state = emptyAttributes();
    relation?.grade_attributes.forEach((attribute, i) => {
        if (!(attribute in state)) return;
        state[attribute as GradeAttributeKey] = {
            active: true,
            aggregation_type: relation.aggregation_types[i] ?? "AVG",
            weight: String(relation.weights[i] ?? 0),
        };
    });
    return state;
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
    const [associationType, setAssociationType] = useState("SUB_COURSE");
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
            setAssociationType(target.relation.association_type || "SUB_COURSE");
            setAttributes(fromRelation(target.relation));
        } else {
            // New children start with the same settings as their siblings.
            const sibling = target.parent.child_curriculum_subjects?.[0]?.relationship_data;
            setChildSubjectId("");
            setAssociationType(sibling?.association_type || "SUB_COURSE");
            setAttributes(
                sibling
                    ? fromRelation(sibling)
                    : { ...emptyAttributes(), mark: { active: true, aggregation_type: "AVG", weight: "0" } },
            );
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

    const updateAttribute = (key: GradeAttributeKey, patch: Partial<AttributeState>) =>
        setAttributes((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

    const validate = (): string | null => {
        if (!childSubjectId) return "Selecciona la sub-materia";
        if (!associationType) return "Selecciona el tipo de asociación";
        const active = GRADE_ATTRIBUTES.filter(({ key }) => attributes[key].active);
        if (active.length === 0) return "Activa al menos un atributo de calificación";
        for (const { key, label } of active) {
            const { aggregation_type, weight } = attributes[key];
            if (!aggregation_type) return `${label}: selecciona el tipo de agregación`;
            if (aggregation_type === "WEIGHT" && !(Number(weight) > 0))
                return `${label}: la ponderación debe ser mayor a 0`;
        }
        return null;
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
            const payload: RelationshipPayload = {
                association_type: associationType,
                grade_attributes: Object.fromEntries(
                    GRADE_ATTRIBUTES.filter(({ key }) => attributes[key].active).map(({ key }) => [
                        key,
                        {
                            aggregation_type: attributes[key].aggregation_type,
                            // Only weighted aggregation uses the weight.
                            weight: attributes[key].aggregation_type === "WEIGHT" ? attributes[key].weight : "0",
                        },
                    ]),
                ),
            };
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
        associationType,
        setAssociationType,
        attributes,
        updateAttribute,
        saveLoading,
        saveError,
        handleSave,
    };
};
