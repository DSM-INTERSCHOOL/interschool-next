import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";

import { GRADE_ATTRIBUTES, RELATION_AGGREGATION_OPTIONS } from "../curriculums/constants";
import {
    AttributeState,
    AttributesState,
    MAX_WEIGHT_TOTAL,
    WeightTotals,
    weightTotal,
} from "../lib/relationAttributes";

interface RelationAttributesEditorProps {
    attributes: AttributesState;
    onChange: (key: GradeAttributeKey, patch: Partial<AttributeState>) => void;
    // Siblings already define which attributes roll up and how: only the
    // weight (weighted aggregation) stays editable.
    lockAggregation?: boolean;
    // Weights the parent's other children already use, and how many children
    // get these settings: shows the running total of weighted attributes.
    weightsUsed?: WeightTotals;
    childCount?: number;
}

// Table to choose which grade attributes a child passes to its parent and how
// they are aggregated (shared by curriculum subjects and courses).
export function RelationAttributesEditor({
    attributes,
    onChange: updateAttribute,
    lockAggregation = false,
    weightsUsed = {},
    childCount = 1,
}: RelationAttributesEditorProps) {
    return (
        <div className="overflow-x-auto">
            {lockAggregation && (
                <p className="text-base-content/60 mb-2 text-xs">
                    La materia padre tiene otros sub-cursos: los atributos y el tipo de agregación son los mismos para
                    todos. Solo se puede ajustar la ponderación cuando la agregación es ponderada.
                </p>
            )}
            <table className="table-sm table w-full">
                <thead>
                    <tr>
                        <th>Atributo</th>
                        <th>Agregación</th>
                        <th className="w-32">Ponderación</th>
                    </tr>
                </thead>
                <tbody>
                    {GRADE_ATTRIBUTES.map(({ key, label }) => {
                        const attribute = attributes[key];
                        return (
                            <tr key={key}>
                                <td>
                                    <label
                                        className={`flex items-center gap-2 ${lockAggregation ? "" : "cursor-pointer"}`}>
                                        <input
                                            type="checkbox"
                                            className="checkbox checkbox-primary checkbox-sm"
                                            checked={attribute.active}
                                            disabled={lockAggregation}
                                            onChange={(e) => updateAttribute(key, { active: e.target.checked })}
                                        />
                                        {label}
                                    </label>
                                </td>
                                <td>
                                    <select
                                        className="select select-bordered select-sm w-full"
                                        value={attribute.aggregation_type}
                                        disabled={lockAggregation || !attribute.active}
                                        onChange={(e) => updateAttribute(key, { aggregation_type: e.target.value })}
                                        aria-label={`Agregación de ${label}`}>
                                        {RELATION_AGGREGATION_OPTIONS.map((option) => (
                                            <option key={option.value} value={option.value}>
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </td>
                                <td>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        className="input input-bordered input-sm w-full"
                                        value={attribute.weight}
                                        disabled={!attribute.active || attribute.aggregation_type !== "WEIGHT"}
                                        onChange={(e) => updateAttribute(key, { weight: e.target.value })}
                                        aria-label={`Ponderación de ${label}`}
                                    />
                                    {attribute.active &&
                                        attribute.aggregation_type === "WEIGHT" &&
                                        (() => {
                                            const total = weightTotal(attributes, weightsUsed, key, childCount);
                                            return (
                                                <div
                                                    className={`mt-1 text-xs ${total > MAX_WEIGHT_TOTAL ? "text-error" : "text-base-content/60"}`}>
                                                    Suma: {+total.toFixed(2)} / {MAX_WEIGHT_TOTAL}
                                                </div>
                                            );
                                        })()}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
