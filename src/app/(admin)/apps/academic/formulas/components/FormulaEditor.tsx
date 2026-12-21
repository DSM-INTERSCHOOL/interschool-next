"use client";

import { RefObject, useRef } from "react";

import { FormulaValidation } from "@/interfaces/IFormula";

import { fieldLabel } from "../constants";

interface FormulaEditorProps {
    value: string;
    onChange: (value: string) => void;
    validation: FormulaValidation | null;
    validating: boolean;
    textareaRef: RefObject<HTMLTextAreaElement | null>;
}

// The formula's text with line numbers, and whether it can be read: its
// error (line and position) or the fields it calculates and what it reads.
export function FormulaEditor({ value, onChange, validation, validating, textareaRef }: FormulaEditorProps) {
    const gutterRef = useRef<HTMLDivElement>(null);
    const lines = Math.max(value.split("\n").length, 12);
    const errorLine = validation?.error?.line ?? null;

    const goToError = () => {
        const position = validation?.error?.position;
        const textarea = textareaRef.current;
        if (textarea == null || position == null) return;
        textarea.focus();
        textarea.setSelectionRange(position, Math.min(position + 1, value.length));
    };

    return (
        <div>
            <div className="border-base-300 focus-within:border-primary flex overflow-hidden rounded-lg border">
                <div
                    ref={gutterRef}
                    aria-hidden
                    className="bg-base-200 text-base-content/40 overflow-hidden py-2 text-right font-mono text-sm leading-6 select-none"
                    style={{ height: `${Math.min(lines, 24) * 1.5 + 1}rem` }}>
                    {Array.from({ length: lines }, (_, i) => (
                        <div
                            key={i}
                            className={`px-2 ${errorLine === i + 1 ? "bg-error/20 text-error font-semibold" : ""}`}>
                            {i + 1}
                        </div>
                    ))}
                </div>
                <textarea
                    ref={textareaRef}
                    className="bg-base-100 w-full resize-none py-2 pr-3 pl-3 font-mono text-sm leading-6 outline-none"
                    style={{ height: `${Math.min(lines, 24) * 1.5 + 1}rem` }}
                    value={value}
                    wrap="off"
                    spellCheck={false}
                    onChange={(e) => onChange(e.target.value)}
                    onScroll={(e) => {
                        if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                    }}
                    onKeyDown={(e) => {
                        // Tab indents instead of leaving the editor.
                        if (e.key !== "Tab") return;
                        e.preventDefault();
                        const { selectionStart, selectionEnd } = e.currentTarget;
                        const next = `${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`;
                        onChange(next);
                        requestAnimationFrame(() =>
                            textareaRef.current?.setSelectionRange(selectionStart + 4, selectionStart + 4),
                        );
                    }}
                    placeholder={'faltas = SUMA(F__1:F__4)\nC = SI(faltas <= 20, PROM(C__1:C__4), MARCA("SD"))'}
                />
            </div>
            <div className="mt-2 min-h-6 text-sm">
                {!value.trim() ? (
                    <span className="text-base-content/50">Escribe la fórmula: una asignación por línea.</span>
                ) : validating && !validation ? (
                    <span className="text-base-content/60">Revisando...</span>
                ) : validation?.valid ? (
                    <div className="text-success flex flex-wrap items-center gap-2">
                        <span className="iconify lucide--check-circle size-4"></span>
                        <span>Fórmula válida. Calcula:</span>
                        {(validation.outputs ?? []).map((code) => (
                            <span key={code} className="badge badge-sm badge-soft badge-success">
                                {code} · {fieldLabel(code)}
                            </span>
                        ))}
                        {!!validation.external_subjects?.length && (
                            <span className="text-base-content/70">
                                · lee de otras materias:{" "}
                                <span className="font-mono">{validation.external_subjects.join(", ")}</span>
                            </span>
                        )}
                    </div>
                ) : validation?.error ? (
                    <div className="text-error flex flex-wrap items-center gap-2">
                        <span className="iconify lucide--circle-alert size-4"></span>
                        <span>
                            {validation.error.line ? `Línea ${validation.error.line}: ` : ""}
                            {validation.error.message}
                        </span>
                        {validation.error.position != null && (
                            <button type="button" className="btn btn-ghost btn-xs" onClick={goToError}>
                                Ir al error
                            </button>
                        )}
                    </div>
                ) : null}
            </div>
        </div>
    );
}
