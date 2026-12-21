"use client";

import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";

import { DEFAULT_COLUMNS, GRADE_COLUMNS } from "../constants";

interface FieldPickerProps<K extends string> {
    selected: K[];
    onChange: (fields: K[]) => void;
    // the fields offered and those of "Calificación y faltas" (by default,
    // the grade's, as the capture shows them)
    options?: { key: K; label: string }[];
    defaults?: K[];
    // where the list opens and how the button looks (the capture's toolbar
    // by default; in a form, an input-like button)
    align?: "start" | "end";
    buttonClassName?: string;
    // what the button says with all chosen, and its icon
    allLabel?: string;
    icon?: string;
    // none chosen is allowed (the button says `placeholder`)
    placeholder?: string;
    // as wide as where it is (in a form's grid)
    block?: boolean;
}

// Multi-select of the grade fields shown (at least one): in the capture and
// in the reports (there, also of the terms).
export function FieldPicker<K extends string = GradeAttributeKey>({
    selected,
    onChange,
    options = GRADE_COLUMNS as unknown as { key: K; label: string }[],
    defaults = DEFAULT_COLUMNS as unknown as K[],
    align = "end",
    buttonClassName = "btn-sm btn-ghost max-w-72",
    allLabel = "Todos los campos",
    icon = "lucide--columns-3",
    placeholder,
    block = false,
}: FieldPickerProps<K>) {
    const canBeEmpty = placeholder !== undefined;
    const keys = options.map((option) => option.key);
    const toggle = (key: K) => {
        const next = selected.includes(key) ? selected.filter((field) => field !== key) : [...selected, key];
        if (next.length > 0 || canBeEmpty) onChange(keys.filter((field) => next.includes(field)));
    };
    const summary =
        selected.length === 0 && canBeEmpty
            ? placeholder
            : selected.length === options.length
              ? allLabel
              : options
                    .filter(({ key }) => selected.includes(key))
                    .map(({ label }) => label)
                    .join(", ");
    const defaultsLabel = options
        .filter(({ key }) => defaults.includes(key))
        .map(({ label }) => label.toLowerCase())
        .join(" y ");

    return (
        <div
            className={`dropdown ${align === "end" ? "dropdown-end" : "dropdown-start"} ${block ? "block w-full" : ""}`}>
            <div
                tabIndex={0}
                role="button"
                className={`btn justify-start font-normal ${block ? "w-full" : ""} ${buttonClassName}`}>
                <span className={`iconify ${icon} size-4 shrink-0`}></span>
                <span className={`truncate ${selected.length === 0 ? "text-base-content/50" : ""}`}>{summary}</span>
                <span className="iconify lucide--chevron-down ml-auto size-4 shrink-0"></span>
            </div>
            <div tabIndex={0} className="dropdown-content bg-base-100 rounded-box z-30 mt-1 w-56 p-2 shadow-lg">
                <ul>
                    {options.map(({ key, label }) => {
                        const checked = selected.includes(key);
                        return (
                            <li key={key}>
                                <label className="hover:bg-base-200 flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-sm"
                                        checked={checked}
                                        disabled={checked && selected.length === 1 && !canBeEmpty}
                                        onChange={() => toggle(key)}
                                    />
                                    {label}
                                </label>
                            </li>
                        );
                    })}
                </ul>
                <div className="border-base-300 mt-1 flex justify-between border-t pt-2">
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => onChange(keys)}>
                        Todos
                    </button>
                    {defaults.length > 0 && (
                        <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => onChange(keys.filter((key) => defaults.includes(key)))}>
                            {defaultsLabel.charAt(0).toUpperCase() + defaultsLabel.slice(1)}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
