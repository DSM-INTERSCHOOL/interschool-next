import { SelectOption } from "../hooks/useAcademicOptions";

interface ToolbarSelectProps {
    label: string; // shown above it
    value: string;
    options: SelectOption[];
    onChange: (value: string) => void;
    placeholder: string; // the empty choice ("Todos los niveles")
    disabled?: boolean;
}

// A list screen's filter: a small select with its name above, on the row
// below the search (as CampusField's compact one).
export function ToolbarSelect({ label, value, options, onChange, placeholder, disabled }: ToolbarSelectProps) {
    return (
        <label className="flex w-full flex-col gap-1 sm:w-48">
            <span className="text-base-content/70 text-sm">{label}</span>
            <select
                className="select select-sm w-full"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                disabled={disabled}>
                <option value="">{placeholder}</option>
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </label>
    );
}
