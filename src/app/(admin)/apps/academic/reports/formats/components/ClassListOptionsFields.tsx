"use client";

import { ClassListOptions } from "@/interfaces/IAcademicReport";

import { FormSection, SelectField, TextField } from "../../../components/FormFields";
import { ORIENTATION_OPTIONS } from "../lib/formatForm";

interface Props {
    options: ClassListOptions;
    onChange: (options: ClassListOptions) => void;
    disabled?: boolean;
}

// A class list's options (inscripción a grupo, a materia): how many empty
// columns its grid has by default (the user may print another number) and
// the page.
export function ClassListOptionsFields({ options, onChange, disabled }: Props) {
    return (
        <FormSection title="Lista">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField
                    label="Columnas de la cuadrícula"
                    type="number"
                    inputMode="numeric"
                    step="1"
                    value={String(options.grid_columns ?? "")}
                    onChange={(value) =>
                        onChange({
                            ...options,
                            grid_columns: Math.max(0, Math.min(40, Math.trunc(Number(value) || 0))),
                        })
                    }
                    hint="Las que propone al imprimir (de 0 a 40); el usuario puede cambiarlas."
                    disabled={disabled}
                />
                <SelectField
                    label="Orientación"
                    value={options.page?.orientation ?? "PORTRAIT"}
                    options={ORIENTATION_OPTIONS}
                    onChange={(value) =>
                        onChange({
                            ...options,
                            page: { ...options.page, orientation: value === "LANDSCAPE" ? "LANDSCAPE" : "PORTRAIT" },
                        })
                    }
                    placeholder="Vertical"
                    hint="Vertical pasa a horizontal cuando la cuadrícula no cabe."
                    disabled={disabled}
                />
            </div>
        </FormSection>
    );
}
