"use client";

import { Dispatch, ReactNode, SetStateAction } from "react";

export interface ChecklistItem {
    id: string;
    name: string;
    code: string;
    // Already in the group: shown checked and disabled, with this note.
    addedNote?: string;
    cells: ReactNode[]; // one per extra column
}

interface SubjectChecklistProps {
    columns: string[]; // headers of the extra columns
    items: ChecklistItem[];
    selected: Set<string>;
    onChange: Dispatch<SetStateAction<Set<string>>>;
    loading?: boolean;
    disabled?: boolean;
    emptyText: string;
}

// Scrollable list of subjects to pick several at once (click the row or the
// checkbox; the header checkbox picks every visible one). Shared by the
// "add subjects" and "add sub-courses" modals.
export function SubjectChecklist({
    columns,
    items,
    selected,
    onChange,
    loading,
    disabled,
    emptyText,
}: SubjectChecklistProps) {
    const selectable = items.filter((item) => !item.addedNote);
    const allSelected = selectable.length > 0 && selectable.every((item) => selected.has(item.id));

    // Updaters, so quick successive clicks don't overwrite each other.
    const toggle = (id: string) =>
        onChange((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const toggleAll = () =>
        onChange((prev) => {
            const next = new Set(prev);
            selectable.forEach((item) => (allSelected ? next.delete(item.id) : next.add(item.id)));
            return next;
        });

    return (
        <div className="border-base-300 min-h-48 flex-1 overflow-y-auto rounded-lg border">
            {loading ? (
                <div className="flex justify-center py-12">
                    <span className="loading loading-spinner"></span>
                </div>
            ) : items.length === 0 ? (
                <p className="text-base-content/60 py-12 text-center text-sm">{emptyText}</p>
            ) : (
                <table className="table-sm table">
                    <thead className="bg-base-100 sticky top-0 z-10">
                        <tr>
                            <th className="w-10">
                                <input
                                    type="checkbox"
                                    className="checkbox checkbox-sm"
                                    checked={allSelected}
                                    onChange={toggleAll}
                                    disabled={disabled || selectable.length === 0}
                                    aria-label="Seleccionar todas las materias visibles"
                                />
                            </th>
                            <th>Materia</th>
                            {columns.map((column) => (
                                <th key={column}>{column}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((item) => {
                            const added = !!item.addedNote;
                            return (
                                <tr
                                    key={item.id}
                                    className={added ? "opacity-50" : "hover cursor-pointer"}
                                    onClick={() => !added && !disabled && toggle(item.id)}>
                                    <td>
                                        <input
                                            type="checkbox"
                                            className="checkbox checkbox-sm"
                                            checked={added || selected.has(item.id)}
                                            disabled={added || disabled}
                                            onChange={() => toggle(item.id)}
                                            onClick={(e) => e.stopPropagation()}
                                            aria-label={item.name}
                                        />
                                    </td>
                                    <td>
                                        <div className="font-medium">{item.name}</div>
                                        <div className="text-base-content/60 font-mono text-xs">
                                            {item.code}
                                            {added && ` · ${item.addedNote}`}
                                        </div>
                                    </td>
                                    {item.cells.map((cell, i) => (
                                        <td key={columns[i]} className="whitespace-nowrap">
                                            {cell}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}
        </div>
    );
}

export const SearchField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <div className="form-control">
        <label className="label">
            <span className="label-text">Buscar</span>
        </label>
        <label className="input flex w-full items-center gap-2">
            <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
            <input
                type="text"
                placeholder="Nombre o clave"
                className="grow"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && onChange("")}
            />
        </label>
    </div>
);

export const ErrorList = ({ errors }: { errors: string[] }) =>
    errors.length > 0 ? (
        <div className="alert alert-error mt-4">
            <span className="iconify lucide--alert-circle size-6"></span>
            <ul>
                {errors.map((line) => (
                    <li key={line}>{line}</li>
                ))}
            </ul>
        </div>
    ) : null;

export const normalizeText = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
