import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";
import { SubTermRead, TermRelationPayload } from "@/interfaces/ITerm";

import { GRADE_ATTRIBUTES } from "../../curriculums/constants";
import { MAX_WEIGHT_TOTAL } from "../../lib/relationAttributes";

// The definition of a result term: which grade attributes come from its
// dependents and how they are aggregated (the same for every dependent), and
// its dependents, each with its weights when the aggregation is weighted.

export interface AttributeRule {
    active: boolean;
    aggregation_type: string;
}

export type AttributeRules = Record<GradeAttributeKey, AttributeRule>;

// A term to create with the result term (it doesn't exist yet).
export interface NewTermDraft {
    term_id: string;
    description: string;
    type: string; // a captured type
    opening_time: string; // the inputs' formats
    closing_time: string;
    publication_time: string;
}

export interface DependentDraft {
    term_id: string;
    description: string;
    type?: string | null;
    weights: Partial<Record<GradeAttributeKey, string>>;
    newTerm?: NewTermDraft; // created when saving
}

export interface SubTermsDefinition {
    attributes: AttributeRules;
    dependents: DependentDraft[];
}

export const defaultAttributeRules = (): AttributeRules =>
    Object.fromEntries(
        GRADE_ATTRIBUTES.map(({ key }) => [key, { active: key === "mark", aggregation_type: "AVG" }]),
    ) as AttributeRules;

export const emptyDefinition = (): SubTermsDefinition => ({ attributes: defaultAttributeRules(), dependents: [] });

export const activeAttributes = (rules: AttributeRules) => GRADE_ATTRIBUTES.filter(({ key }) => rules[key].active);

export const weightedAttributes = (rules: AttributeRules) =>
    activeAttributes(rules).filter(({ key }) => rules[key].aggregation_type === "WEIGHT");

// From the API: the attributes and aggregations of the first sub-term (they
// are the same for all), and each one's weights.
export const definitionFromApi = (subTerms: SubTermRead[]): SubTermsDefinition => {
    const attributes = defaultAttributeRules();
    const first = subTerms[0]?.relationship_data;
    if (first) {
        GRADE_ATTRIBUTES.forEach(({ key }) => (attributes[key] = { ...attributes[key], active: false }));
        first.grade_attributes.forEach((attribute, i) => {
            if (attribute in attributes)
                attributes[attribute as GradeAttributeKey] = {
                    active: true,
                    aggregation_type: first.aggregation_types[i] ?? "AVG",
                };
        });
    }
    return {
        attributes,
        dependents: subTerms.map(({ sub_term, relationship_data }) => ({
            term_id: sub_term.term_id,
            description: sub_term.description ?? "",
            type: sub_term.type,
            weights: Object.fromEntries(
                relationship_data.grade_attributes.map((attribute, i) => [
                    attribute,
                    String(relationship_data.weights[i] ?? 0),
                ]),
            ),
        })),
    };
};

export const payloadOf = (rules: AttributeRules, dependent: DependentDraft): TermRelationPayload => ({
    grade_attributes: Object.fromEntries(
        activeAttributes(rules).map(({ key }) => [
            key,
            {
                aggregation_type: rules[key].aggregation_type,
                weight: rules[key].aggregation_type === "WEIGHT" ? String(Number(dependent.weights[key]) || 0) : "0",
            },
        ]),
    ),
});

export const weightSum = (definition: SubTermsDefinition, key: GradeAttributeKey) =>
    definition.dependents.reduce((total, dependent) => total + (Number(dependent.weights[key]) || 0), 0);

export const checkDefinition = (definition: SubTermsDefinition): string | null => {
    if (!definition.dependents.length)
        return "Un periodo calculado (resultado o final) necesita al menos un periodo dependiente";
    if (!activeAttributes(definition.attributes).length)
        return "Elige al menos un dato de calificación que se calcule de los dependientes";
    for (const { key, label } of weightedAttributes(definition.attributes)) {
        const missing = definition.dependents.find((dependent) => !(Number(dependent.weights[key]) > 0));
        if (missing) return `${label}: indica la ponderación del periodo ${missing.term_id} (mayor a 0)`;
        const total = weightSum(definition, key);
        if (total > MAX_WEIGHT_TOTAL + 1e-9)
            return `${label}: la suma de las ponderaciones es ${+total.toFixed(2)}; no puede pasar de ${MAX_WEIGHT_TOTAL}`;
    }
    return null;
};

export const checkNewTerm = (draft: NewTermDraft, taken: Set<string>): string | null => {
    if (!/^\d+$/.test(draft.term_id)) return "La clave del periodo es requerida y debe ser numérica";
    if (taken.has(draft.term_id)) return `Ya existe un periodo con la clave ${draft.term_id} en este ciclo y nivel`;
    if (!draft.description.trim()) return "La descripción es requerida";
    if (!draft.opening_time || !draft.closing_time || !draft.publication_time)
        return "Las fechas de apertura, cierre y publicación son requeridas";
    if (draft.closing_time < draft.opening_time) return "La fecha de cierre no puede ser anterior a la de apertura";
    return null;
};

const sameRelation = (a: TermRelationPayload, b: TermRelationPayload) =>
    JSON.stringify(Object.entries(a.grade_attributes).sort()) ===
    JSON.stringify(Object.entries(b.grade_attributes).sort());

// What saving changes: the relations to remove (dropped, or changed: they are
// made again) and to add.
export const relationChanges = (saved: SubTermsDefinition, wanted: SubTermsDefinition) => {
    const before = new Map(
        saved.dependents.map((dependent) => [dependent.term_id, payloadOf(saved.attributes, dependent)]),
    );
    const after = new Map(
        wanted.dependents.map((dependent) => [dependent.term_id, payloadOf(wanted.attributes, dependent)]),
    );
    const remove = [...before.keys()].filter((termId) => {
        const next = after.get(termId);
        return !next || !sameRelation(before.get(termId)!, next);
    });
    const add = [...after.entries()]
        .filter(([termId, payload]) => {
            const previous = before.get(termId);
            return !previous || !sameRelation(previous, payload);
        })
        .map(([termId, payload]) => ({ termId, payload }));
    return { remove, add };
};

// "Calificación: promedio · Faltas: suma"
export const describeRules = (rules: AttributeRules, aggregationLabel: (value: string) => string) =>
    activeAttributes(rules)
        .map(({ key, label }) => `${label}: ${aggregationLabel(rules[key].aggregation_type).toLowerCase()}`)
        .join(" · ");
