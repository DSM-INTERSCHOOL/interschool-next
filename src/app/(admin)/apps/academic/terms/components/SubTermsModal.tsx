"use client";

import { useEffect, useMemo, useState } from "react";

import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";
import { TermRead } from "@/interfaces/ITerm";

import { ErrorAlert, SelectField, TextField } from "../../components/FormFields";
import { GRADE_ATTRIBUTES, RELATION_AGGREGATION_OPTIONS } from "../../curriculums/constants";
import { MAX_WEIGHT_TOTAL } from "../../lib/relationAttributes";
import {
    CAPTURED_TERM_TYPE_OPTIONS,
    TERM_TYPE_OPTIONS,
    formatDateTime,
    fromDateTimeInput,
    onlyDigits,
    optionLabel,
} from "../constants";
import {
    DependentDraft,
    NewTermDraft,
    SubTermsDefinition,
    checkDefinition,
    checkNewTerm,
    weightSum,
    weightedAttributes,
} from "../lib/subTerms";

// The aggregations a term's grade can take from its dependents.
const AGGREGATIONS = RELATION_AGGREGATION_OPTIONS.filter((option) => option.value !== "COPY");

interface SubTermsModalProps {
    isOpen: boolean;
    definition: SubTermsDefinition;
    candidates: TermRead[]; // terms of the same year and stage, but itself
    candidatesLoading: boolean;
    newTermDefaults: Omit<NewTermDraft, "term_id" | "description">;
    onClose: () => void;
    onApply: (definition: SubTermsDefinition) => void;
    // Calculate it with a formula of the catalog instead.
    onUseFormula?: () => void;
}

const emptyNewTerm = (defaults: SubTermsModalProps["newTermDefaults"]): NewTermDraft => ({
    term_id: "",
    description: "",
    ...defaults,
});

// Defines a result term: how its grade is calculated and from which terms
// (existing ones or new ones, made when the term is saved).
export function SubTermsModal({
    isOpen,
    definition,
    candidates,
    candidatesLoading,
    newTermDefaults,
    onClose,
    onApply,
    onUseFormula,
}: SubTermsModalProps) {
    const [draft, setDraft] = useState<SubTermsDefinition>(definition);
    const [newTerm, setNewTerm] = useState<NewTermDraft | null>(null);
    const [problem, setProblem] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setDraft(definition);
        setNewTerm(null);
        setProblem(null);
    }, [isOpen, definition]);

    // The rows: the existing terms and the new ones of this definition.
    const rows = useMemo(() => {
        const existing = candidates.map((term) => ({
            term_id: term.term_id,
            description: term.description ?? "",
            type: term.type,
            opening: term.opening_time,
            isNew: false,
        }));
        const created = draft.dependents
            .filter((dependent) => dependent.newTerm)
            .map((dependent) => ({
                term_id: dependent.term_id,
                description: dependent.description,
                type: dependent.type,
                opening: fromDateTimeInput(dependent.newTerm!.opening_time),
                isNew: true,
            }));
        return [...existing, ...created].sort(
            (a, b) => (a.opening ?? "").localeCompare(b.opening ?? "") || Number(a.term_id) - Number(b.term_id),
        );
    }, [candidates, draft.dependents]);

    if (!isOpen) return null;

    const weighted = weightedAttributes(draft.attributes);
    const selected = new Map(draft.dependents.map((dependent) => [dependent.term_id, dependent]));
    const takenKeys = new Set(rows.map((row) => row.term_id));

    const setAttribute = (
        key: GradeAttributeKey,
        patch: Partial<SubTermsDefinition["attributes"][GradeAttributeKey]>,
    ) =>
        setDraft((prev) => ({
            ...prev,
            attributes: { ...prev.attributes, [key]: { ...prev.attributes[key], ...patch } },
        }));

    const toggle = (row: (typeof rows)[number]) =>
        setDraft((prev) => {
            if (selected.has(row.term_id)) {
                return { ...prev, dependents: prev.dependents.filter((d) => d.term_id !== row.term_id) };
            }
            const dependent: DependentDraft = {
                term_id: row.term_id,
                description: row.description,
                type: row.type,
                weights: {},
            };
            return { ...prev, dependents: [...prev.dependents, dependent] };
        });

    const setWeight = (termId: string, key: GradeAttributeKey, value: string) =>
        setDraft((prev) => ({
            ...prev,
            dependents: prev.dependents.map((d) =>
                d.term_id === termId ? { ...d, weights: { ...d.weights, [key]: value } } : d,
            ),
        }));

    const addNewTerm = () => {
        if (!newTerm) return;
        const error = checkNewTerm(newTerm, takenKeys);
        setProblem(error);
        if (error) return;
        setDraft((prev) => ({
            ...prev,
            dependents: [
                ...prev.dependents,
                {
                    term_id: newTerm.term_id,
                    description: newTerm.description.trim(),
                    type: newTerm.type,
                    weights: {},
                    newTerm: { ...newTerm, description: newTerm.description.trim() },
                },
            ],
        }));
        setNewTerm(null);
    };

    const apply = () => {
        if (newTerm) return setProblem("Agrega o descarta el periodo nuevo antes de aplicar");
        const error = checkDefinition(draft);
        setProblem(error);
        if (!error) onApply(draft);
    };

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-4xl">
                <h3 className="text-lg font-bold">Periodos dependientes</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    Su calificación no se captura: se calcula de los periodos dependientes, para cada curso. Mientras
                    falten calificaciones, cómo se promedia (total, incremental o completo) lo define la configuración
                    de calificaciones en sus reglas por tipo de periodo. Los cambios se guardan al guardar el periodo.
                </p>

                <div className="mt-4">
                    <ErrorAlert message={problem} />
                </div>

                <h4 className="text-base-content/70 mt-2 mb-1 text-xs font-semibold uppercase">Cómo se calcula</h4>
                <div className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                    {GRADE_ATTRIBUTES.map(({ key, label }) => {
                        const rule = draft.attributes[key];
                        return (
                            <div key={key} className="flex items-center gap-2">
                                <label className="flex w-36 cursor-pointer items-center gap-2 text-sm">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-primary checkbox-sm"
                                        checked={rule.active}
                                        onChange={(e) => setAttribute(key, { active: e.target.checked })}
                                    />
                                    {label}
                                </label>
                                <select
                                    className="select select-sm grow"
                                    value={rule.aggregation_type}
                                    disabled={!rule.active}
                                    onChange={(e) => setAttribute(key, { aggregation_type: e.target.value })}
                                    aria-label={`Agregación de ${label}`}>
                                    {AGGREGATIONS.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        );
                    })}
                </div>

                <div className="mt-5 mb-1 flex items-center justify-between gap-2">
                    <h4 className="text-base-content/70 text-xs font-semibold uppercase">
                        Periodos dependientes ({draft.dependents.length})
                    </h4>
                    {!newTerm && (
                        <button
                            type="button"
                            className="btn btn-outline btn-xs"
                            onClick={() => setNewTerm(emptyNewTerm(newTermDefaults))}>
                            <span className="iconify lucide--plus size-3.5"></span>
                            Nuevo periodo
                        </button>
                    )}
                </div>

                {newTerm && (
                    <div className="bg-base-200/60 rounded-box mb-3 p-3">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                            <TextField
                                label="Clave"
                                value={newTerm.term_id}
                                onChange={(value) => setNewTerm({ ...newTerm, term_id: onlyDigits(value) })}
                                inputMode="numeric"
                                placeholder="Ej. 2"
                            />
                            <TextField
                                label="Descripción"
                                value={newTerm.description}
                                onChange={(value) => setNewTerm({ ...newTerm, description: value })}
                                placeholder="Ej. P2"
                            />
                            <SelectField
                                label="Tipo"
                                value={newTerm.type}
                                options={CAPTURED_TERM_TYPE_OPTIONS}
                                onChange={(value) => setNewTerm({ ...newTerm, type: value })}
                            />
                            <TextField
                                label="Apertura de captura"
                                type="datetime-local"
                                value={newTerm.opening_time}
                                onChange={(value) => setNewTerm({ ...newTerm, opening_time: value })}
                            />
                            <TextField
                                label="Cierre de captura"
                                type="datetime-local"
                                value={newTerm.closing_time}
                                onChange={(value) => setNewTerm({ ...newTerm, closing_time: value })}
                            />
                            <TextField
                                label="Publicación"
                                type="datetime-local"
                                value={newTerm.publication_time}
                                onChange={(value) => setNewTerm({ ...newTerm, publication_time: value })}
                            />
                        </div>
                        <div className="mt-3 flex justify-end gap-2">
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewTerm(null)}>
                                Descartar
                            </button>
                            <button type="button" className="btn btn-primary btn-sm" onClick={addNewTerm}>
                                Agregar como dependiente
                            </button>
                        </div>
                    </div>
                )}

                <div className="max-h-80 overflow-auto">
                    <table className="table-sm table w-full">
                        <thead>
                            <tr>
                                <th></th>
                                <th>Clave</th>
                                <th>Descripción</th>
                                <th>Tipo</th>
                                <th>Apertura</th>
                                {weighted.map(({ key, label }) => (
                                    <th key={key} className="text-right">
                                        Peso {label.toLowerCase()}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {candidatesLoading ? (
                                <tr>
                                    <td colSpan={5 + weighted.length} className="py-6 text-center">
                                        <span className="loading loading-spinner loading-sm"></span>
                                    </td>
                                </tr>
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={5 + weighted.length}
                                        className="text-base-content/60 py-6 text-center text-sm">
                                        No hay otros periodos en este ciclo y nivel: agrega uno nuevo.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((row) => {
                                    const dependent = selected.get(row.term_id);
                                    return (
                                        <tr key={row.term_id} className={dependent ? "bg-primary/5" : undefined}>
                                            <td>
                                                <input
                                                    type="checkbox"
                                                    className="checkbox checkbox-primary checkbox-sm"
                                                    checked={!!dependent}
                                                    onChange={() => toggle(row)}
                                                    aria-label={`Depende del periodo ${row.term_id}`}
                                                />
                                            </td>
                                            <td className="font-mono">{row.term_id}</td>
                                            <td>
                                                {row.description}
                                                {row.isNew && (
                                                    <span className="badge badge-info badge-soft badge-sm ml-2">
                                                        Nuevo
                                                    </span>
                                                )}
                                            </td>
                                            <td className="whitespace-nowrap">
                                                {optionLabel(TERM_TYPE_OPTIONS, row.type)}
                                            </td>
                                            <td className="whitespace-nowrap">{formatDateTime(row.opening)}</td>
                                            {weighted.map(({ key }) => (
                                                <td key={key} className="text-right">
                                                    {dependent && (
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={MAX_WEIGHT_TOTAL}
                                                            step="any"
                                                            className="input input-sm w-20 text-right"
                                                            value={dependent.weights[key] ?? ""}
                                                            onChange={(e) =>
                                                                setWeight(row.term_id, key, e.target.value)
                                                            }
                                                            onKeyDown={(e) =>
                                                                ["-", "+", "e", "E"].includes(e.key) &&
                                                                e.preventDefault()
                                                            }
                                                        />
                                                    )}
                                                </td>
                                            ))}
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                        {weighted.length > 0 && draft.dependents.length > 0 && (
                            <tfoot>
                                <tr>
                                    <td colSpan={5} className="text-right">
                                        Suma (máximo {MAX_WEIGHT_TOTAL})
                                    </td>
                                    {weighted.map(({ key }) => {
                                        const total = weightSum(draft, key);
                                        return (
                                            <td
                                                key={key}
                                                className={`text-right ${total > MAX_WEIGHT_TOTAL ? "text-error" : ""}`}>
                                                {+total.toFixed(2)}
                                            </td>
                                        );
                                    })}
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>

                <div className="modal-action">
                    {onUseFormula && (
                        <button type="button" className="btn btn-ghost mr-auto" onClick={onUseFormula}>
                            <span className="iconify lucide--sigma size-4"></span>
                            Calcular con fórmula
                        </button>
                    )}
                    <button type="button" className="btn btn-ghost" onClick={onClose}>
                        Cancelar
                    </button>
                    <button type="button" className="btn btn-primary" onClick={apply}>
                        Aplicar
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={onClose}></div>
        </div>
    );
}
