"use client";

import { useState } from "react";

import { CoreStudentResult } from "@/interfaces/IEnrollment";

import { studentFullName } from "../../lib/enrollmentSync";
import { useStudentSearch } from "../hooks/useStudentSearch";

interface StudentSearchFieldProps {
    student: CoreStudentResult | null;
    onSelect: (student: CoreStudentResult | null) => void;
    className?: string;
}

// Search box for a student (core); shows the selected one with a button to
// change it.
export function StudentSearchField({ student, onSelect, className = "" }: StudentSearchFieldProps) {
    const { query, setQuery, results, loading, error, tooShort } = useStudentSearch();
    const [open, setOpen] = useState(false);

    const pick = (result: CoreStudentResult) => {
        onSelect(result);
        setQuery("");
        setOpen(false);
    };

    return (
        <div className={`form-control ${className}`}>
            <label className="label">
                <span className="label-text">Alumno</span>
            </label>
            {student ? (
                <div className="input input-bordered flex w-full items-center gap-2">
                    <span className="iconify lucide--user text-base-content/60 size-4 shrink-0"></span>
                    <span className="grow truncate font-medium">{studentFullName(student)}</span>
                    <span className="text-base-content/60 font-mono text-xs">{student.person_internal_id}</span>
                    <button className="btn btn-ghost btn-xs" onClick={() => onSelect(null)} title="Cambiar alumno">
                        <span className="iconify lucide--x size-4"></span>
                    </button>
                </div>
            ) : (
                <div className="relative">
                    <label className="input input-bordered flex w-full items-center gap-2">
                        <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                        <input
                            type="text"
                            className="grow"
                            placeholder="Nombre, matrícula o correo"
                            value={query}
                            onChange={(e) => {
                                setQuery(e.target.value);
                                setOpen(true);
                            }}
                            onFocus={() => setOpen(true)}
                            onBlur={() => setTimeout(() => setOpen(false), 150)}
                            onKeyDown={(e) => {
                                if (e.key === "Escape") setOpen(false);
                                if (e.key === "Enter" && results.length === 1) pick(results[0]);
                            }}
                            aria-label="Buscar alumno"
                        />
                        {loading && <span className="loading loading-spinner loading-xs"></span>}
                    </label>
                    {open && !tooShort && (
                        <ul className="bg-base-100 border-base-300 absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border shadow-lg">
                            {error ? (
                                <li className="text-error p-3 text-sm">{error}</li>
                            ) : results.length === 0 ? (
                                <li className="text-base-content/60 p-3 text-sm">
                                    {loading ? "Buscando..." : "Sin resultados"}
                                </li>
                            ) : (
                                results.map((result) => (
                                    <li key={result.id}>
                                        <button
                                            type="button"
                                            className="hover:bg-base-200 grid w-full grid-cols-[6rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 px-3 py-2 text-left"
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => pick(result)}>
                                            <span className="text-base-content/70">{result.person_internal_id}</span>
                                            <span className="truncate">{studentFullName(result)}</span>
                                            {/* the search also finds by email: shown to see why it matched */}
                                            <span
                                                className="text-base-content/70 truncate"
                                                title={result.email ?? undefined}>
                                                {result.email ?? ""}
                                            </span>
                                        </button>
                                    </li>
                                ))
                            )}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}
