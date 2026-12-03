"use client";

import { useMemo, useState } from "react";

export interface BlockOption {
    value: string;
    label: string;
    detail?: string;
    // why it can't be picked
    disabled?: string | null;
}

interface BlockPickerProps {
    options: BlockOption[];
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
}

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// A select with search: type to narrow the blocks by name or group.
export function BlockPicker({ options, value, onChange, disabled }: BlockPickerProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const selected = options.find((option) => option.value === value);

    const visible = useMemo(() => {
        const term = normalize(query.trim());
        return term ? options.filter((option) => normalize(`${option.label} ${option.value}`).includes(term)) : options;
    }, [options, query]);

    const pick = (option: BlockOption) => {
        if (option.disabled) return;
        onChange(option.value);
        setQuery("");
        setOpen(false);
    };

    return (
        <div className="relative w-full max-w-md">
            <label className="input input-sm input-bordered flex w-full items-center gap-2">
                <span className="iconify lucide--blocks text-base-content/50 size-4 shrink-0"></span>
                <input
                    type="text"
                    className="grow"
                    placeholder={selected ? selected.label : "Buscar bloque..."}
                    value={open ? query : (selected?.label ?? "")}
                    disabled={disabled}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setOpen(true);
                    }}
                    onFocus={() => setOpen(true)}
                    onBlur={() => setTimeout(() => setOpen(false), 150)}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") setOpen(false);
                        if (e.key === "Enter") {
                            const enabled = visible.filter((option) => !option.disabled);
                            if (enabled.length === 1) pick(enabled[0]);
                        }
                    }}
                    aria-label="Buscar bloque"
                />
                <span className="iconify lucide--chevron-down text-base-content/50 size-4 shrink-0"></span>
            </label>
            {open && !disabled && (
                <ul className="bg-base-100 border-base-300 absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border shadow-lg">
                    {visible.length === 0 ? (
                        <li className="text-base-content/60 p-3 text-sm">Ningún bloque coincide</li>
                    ) : (
                        visible.map((option) => (
                            <li key={option.value}>
                                <button
                                    type="button"
                                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${
                                        option.disabled
                                            ? "text-base-content/40 cursor-not-allowed"
                                            : "hover:bg-base-200"
                                    } ${option.value === value ? "bg-primary/10 font-medium" : ""}`}
                                    title={option.disabled ?? undefined}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => pick(option)}>
                                    <span className="truncate">{option.label}</span>
                                    <span className="text-base-content/60 shrink-0 text-xs">
                                        {option.disabled ?? option.detail}
                                    </span>
                                </button>
                            </li>
                        ))
                    )}
                </ul>
            )}
        </div>
    );
}
