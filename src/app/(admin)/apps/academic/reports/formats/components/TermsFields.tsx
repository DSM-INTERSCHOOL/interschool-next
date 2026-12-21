"use client";

import { TermSelection } from "@/interfaces/IAcademicReport";

import { CheckboxField, FieldShell, SelectField } from "../../../components/FormFields";
import { SelectOption } from "../../../hooks/useAcademicOptions";

export const toggle = <T,>(values: T[], value: T, checked: boolean): T[] =>
    checked ? (values.includes(value) ? values : [...values, value]) : values.filter((item) => item !== value);

interface TermsFieldsProps {
    terms: { selection: TermSelection; types: string[] | null };
    selectionOptions: SelectOption[];
    typeOptions: SelectOption[];
    onChange: (terms: { selection: TermSelection; types: string[] | null }) => void;
    disabled?: boolean;
}

// Which terms a report prints: one, all or the user chooses; of which types
// (none checked: every one).
export function TermsFields({ terms, selectionOptions, typeOptions, onChange, disabled }: TermsFieldsProps) {
    const types = terms.types ?? [];
    return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SelectField
                label="Periodos que imprime"
                value={terms.selection}
                options={selectionOptions}
                onChange={(value) => onChange({ ...terms, selection: (value || "BOTH") as TermSelection })}
                placeholder="Elige"
                disabled={disabled}
            />
            <FieldShell label="Tipos de periodo" hint="Sin ninguno marcado: todos los tipos">
                <div className="flex flex-wrap gap-x-4">
                    {typeOptions.map((type) => (
                        <CheckboxField
                            key={type.value}
                            label={type.label}
                            checked={types.includes(type.value)}
                            onChange={(checked) => {
                                const next = toggle(types, type.value, checked);
                                onChange({ ...terms, types: next.length ? next : null });
                            }}
                            disabled={disabled}
                        />
                    ))}
                </div>
            </FieldShell>
        </div>
    );
}
