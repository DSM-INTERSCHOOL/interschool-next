"use client";

import { ReactNode } from "react";

import { SelectOption } from "../../hooks/useAcademicOptions";

export interface SelectionItem {
    label: string;
    value: string;
    wide?: boolean; // a long value (the course): several columns of the summary
}

// The label of the chosen option (the value itself when it isn't listed).
export const optionLabel = (options: SelectOption[], value: string) =>
    options.find((option) => String(option.value) === String(value))?.label ?? value;

interface SelectionFrameProps {
    // Collapsed: one line with what is selected and "Cambiar".
    collapsed: boolean;
    onToggle: () => void;
    canCollapse: boolean; // the selection is complete
    items: SelectionItem[]; // what is selected, in order (empty values are skipped)
    children: ReactNode; // the selection fields
}

// The frame where the course and term of the capture are chosen. Once they
// are, it folds into a summary so the capture starts near the top.
export function SelectionFrame({ collapsed, onToggle, canCollapse, items, children }: SelectionFrameProps) {
    const shown = items.filter((item) => item.value);
    return (
        <div className="card bg-base-100 shadow-lg">
            {collapsed ? (
                <div className="flex items-center gap-3 px-6 py-3">
                    <span className="iconify lucide--filter text-base-content/50 size-4 shrink-0"></span>
                    {/* Columns, so the items line up from row to row (own grid: the
                        card's body styles don't set its spacing). */}
                    <div
                        className="grid min-w-0 flex-1 grid-cols-2 items-center md:grid-cols-4 xl:grid-cols-6"
                        style={{ columnGap: "1.5rem", rowGap: "0.25rem" }}>
                        {shown.map((item) => (
                            <span
                                key={item.label}
                                className={`truncate text-sm ${item.wide ? "col-span-2 xl:col-span-3" : ""}`}
                                title={`${item.label}: ${item.value}`}>
                                <span className="text-base-content/60">{item.label}:</span>{" "}
                                <span className="font-medium">{item.value}</span>
                            </span>
                        ))}
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={onToggle}>
                        <span className="iconify lucide--pencil size-4"></span>
                        Cambiar
                    </button>
                </div>
            ) : (
                <div className="card-body">
                    {children}
                    {canCollapse && (
                        <div className="flex justify-end">
                            <button type="button" className="btn btn-ghost btn-sm" onClick={onToggle}>
                                <span className="iconify lucide--chevron-up size-4"></span>
                                Contraer
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
