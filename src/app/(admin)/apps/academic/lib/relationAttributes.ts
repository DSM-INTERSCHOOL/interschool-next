import { CurriculumSubjectRelationData, GradeAttributeKey, RelationshipPayload } from "@/interfaces/ICurriculumSubject";

import { GRADE_ATTRIBUTES } from "../curriculums/constants";

// How each grade attribute of a child (curriculum sub-subject or sub-course)
// rolls up into its parent. Curriculum subjects and courses share the shape.

export interface AttributeState {
    active: boolean;
    aggregation_type: string;
    weight: string;
}

export type AttributesState = Record<GradeAttributeKey, AttributeState>;

export const emptyAttributes = (): AttributesState =>
    Object.fromEntries(
        GRADE_ATTRIBUTES.map(({ key }) => [key, { active: false, aggregation_type: "AVG", weight: "0" }]),
    ) as AttributesState;

// Default for a new child without siblings: only the mark, averaged.
export const defaultAttributes = (): AttributesState => ({
    ...emptyAttributes(),
    mark: { active: true, aggregation_type: "AVG", weight: "0" },
});

// The API returns the relationship as parallel lists.
export const fromRelation = (relation?: CurriculumSubjectRelationData | null): AttributesState => {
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

export const validateAttributes = (attributes: AttributesState): string | null => {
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

export const toRelationPayload = (associationType: string, attributes: AttributesState): RelationshipPayload => ({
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
});

// --- Weighted aggregation: the weights of a parent's children, per
// attribute, can't add up to more than 100.

export const MAX_WEIGHT_TOTAL = 100;

export type WeightTotals = Partial<Record<GradeAttributeKey, number>>;

// Weights already given by the other children of the parent.
export const siblingWeights = (relations: (CurriculumSubjectRelationData | null | undefined)[]): WeightTotals => {
    const totals: WeightTotals = {};
    relations.forEach((relation) =>
        relation?.grade_attributes.forEach((attribute, i) => {
            if (relation.aggregation_types[i] !== "WEIGHT") return;
            const key = attribute as GradeAttributeKey;
            totals[key] = (totals[key] ?? 0) + (Number(relation.weights[i]) || 0);
        }),
    );
    return totals;
};

// Total per weighted attribute once `count` children with these weights are added.
export const weightTotal = (attributes: AttributesState, used: WeightTotals, key: GradeAttributeKey, count = 1) =>
    (used[key] ?? 0) + (Number(attributes[key].weight) || 0) * count;

export const validateWeightTotals = (attributes: AttributesState, used: WeightTotals, count = 1): string | null => {
    for (const { key, label } of GRADE_ATTRIBUTES) {
        const attribute = attributes[key];
        if (!attribute.active || attribute.aggregation_type !== "WEIGHT") continue;
        const total = weightTotal(attributes, used, key, count);
        if (total > MAX_WEIGHT_TOTAL + 1e-9) {
            const available = Math.max(0, MAX_WEIGHT_TOTAL - (used[key] ?? 0));
            const each = count > 1 ? ` (${count} × ${attribute.weight})` : "";
            return `${label}: la suma de las ponderaciones sería ${+total.toFixed(2)}${each}; no puede pasar de ${MAX_WEIGHT_TOTAL}. Disponible: ${+available.toFixed(2)}`;
        }
    }
    return null;
};

// --- Changing how every child of a parent rolls up ------------------------

// A sibling's attributes with the aggregation chosen for all (`rules`): it
// keeps its own weight where it already weighted that attribute; otherwise
// it takes the one given in `rules`.
export const withAggregation = (previous: AttributesState, rules: AttributesState): AttributesState =>
    Object.fromEntries(
        GRADE_ATTRIBUTES.map(({ key }) => {
            const rule = rules[key];
            const before = previous[key];
            const keepWeight =
                before.active && before.aggregation_type === "WEIGHT" && rule.aggregation_type === "WEIGHT";
            return [key, { ...rule, weight: keepWeight ? before.weight : rule.weight }];
        }),
    ) as AttributesState;

// Weights of some children, per weighted attribute.
export const attributeWeightTotals = (children: AttributesState[]): WeightTotals => {
    const totals: WeightTotals = {};
    children.forEach((attributes) =>
        GRADE_ATTRIBUTES.forEach(({ key }) => {
            const attribute = attributes[key];
            if (!attribute.active || attribute.aggregation_type !== "WEIGHT") return;
            totals[key] = (totals[key] ?? 0) + (Number(attribute.weight) || 0);
        }),
    );
    return totals;
};
