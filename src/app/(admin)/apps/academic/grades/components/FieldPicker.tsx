"use client";

import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";

import { DEFAULT_COLUMNS, GRADE_COLUMNS } from "../constants";

interface FieldPickerProps {
    selected: GradeAttributeKey[];
    onChange: (fields: GradeAttributeKey[]) => void;
}

// Multi-select of the grade fields shown in the capture (at least one).
export function FieldPicker({ selected, onChange }: FieldPickerProps) {
    const toggle = (key: GradeAttributeKey) => {
        const next = selected.includes(key) ? selected.filter((field) => field !== key) : [...selected, key];
        if (next.length > 0) onChange(GRADE_COLUMNS.map((c) => c.key).filter((field) => next.includes(field)));
    };
    const summary =
        selected.length === GRADE_COLUMNS.length
            ? "Todos los campos"
            : GRADE_COLUMNS.filter(({ key }) => selected.includes(key))
                  .map(({ label }) => label)
                  .join(", ");

    return (
        <div className="dropdown dropdown-end">
            <div tabIndex={0} role="button" className="btn btn-sm btn-ghost max-w-72 justify-start font-normal">
                <span className="iconify lucide--columns-3 size-4 shrink-0"></span>
                <span className="truncate">{summary}</span>
                <span className="iconify lucide--chevron-down size-4 shrink-0"></span>
            </div>
            <div tabIndex={0} className="dropdown-content bg-base-100 rounded-box z-30 mt-1 w-56 p-2 shadow-lg">
                <ul>
                    {GRADE_COLUMNS.map(({ key, label }) => {
                        const checked = selected.includes(key);
                        return (
                            <li key={key}>
                                <label className="hover:bg-base-200 flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-sm"
                                        checked={checked}
                                        disabled={checked && selected.length === 1}
                                        onChange={() => toggle(key)}
                                    />
                                    {label}
                                </label>
                            </li>
                        );
                    })}
                </ul>
                <div className="border-base-300 mt-1 flex justify-between border-t pt-2">
                    <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => onChange(GRADE_COLUMNS.map((c) => c.key))}>
                        Todos
                    </button>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => onChange(DEFAULT_COLUMNS)}>
                        Calificación y faltas
                    </button>
                </div>
            </div>
        </div>
    );
}
