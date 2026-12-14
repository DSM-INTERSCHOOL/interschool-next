"use client";

import { useEffect, useState } from "react";

import { FormulaValidation } from "@/interfaces/IFormula";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { validateTermFilter } from "@/services/formula.service";

import { CheckboxField, FieldShell, FormSection, TextField } from "../../components/FormFields";

interface Props {
    isFiltered: boolean;
    condition: string;
    formula: string;
    onFilteredChange: (value: boolean) => void;
    onConditionChange: (value: string) => void;
    onFormulaChange: (value: string) => void;
}

const EXAMPLE = `faltas = SUMA(F__1:F__5)
faltas < 3 Y L__4 = "EX" O SUMA(C__1:C__3) > 9`;

// A filtered term applies only to the students that meet its condition: the
// formulas' language, its last line true or false (the lines before it,
// variables). The capture sheet shows only those students.
export function TermFilter({
    isFiltered,
    condition,
    formula,
    onFilteredChange,
    onConditionChange,
    onFormulaChange,
}: Props) {
    const [validation, setValidation] = useState<FormulaValidation | null>(null);
    const [checkError, setCheckError] = useState<string | null>(null);
    const [showHelp, setShowHelp] = useState(false);

    // checked as it's written (after a pause)
    useEffect(() => {
        if (!isFiltered || !formula.trim()) {
            setValidation(null);
            setCheckError(null);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const result = await validateTermFilter({ schoolId: getOrgConfig().schoolId, expression: formula });
                if (!cancelled) {
                    setValidation(result);
                    setCheckError(null);
                }
            } catch (err) {
                if (!cancelled) setCheckError(getApiErrorMessage(err, "No se pudo revisar la condición"));
            }
        }, 500);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [isFiltered, formula]);

    return (
        <FormSection title="Filtro">
            <CheckboxField
                label="Periodo filtrado"
                checked={isFiltered}
                onChange={onFilteredChange}
                hint="En la captura de este periodo solo aparecen los alumnos que cumplen la condición."
            />
            {isFiltered && (
                <div className="mt-2 grid grid-cols-1 gap-4">
                    <TextField
                        label="Descripción de la condición"
                        value={condition}
                        onChange={onConditionChange}
                        placeholder="Menos de 3 faltas y exento en el periodo 4, o más de 9 en los periodos 1 a 3"
                        hint="Como la leen los profesores: se muestra en la captura."
                    />
                    <FieldShell label="Condición (fórmula)">
                        <textarea
                            className={`textarea textarea-bordered min-h-24 w-full font-mono text-sm ${
                                validation && !validation.valid ? "textarea-error" : ""
                            }`}
                            value={formula}
                            onChange={(e) => onFormulaChange(e.target.value)}
                            placeholder={EXAMPLE}
                            spellCheck={false}
                        />
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span>
                                {!formula.trim() ? (
                                    <span className="text-base-content/60">Escribe la condición.</span>
                                ) : checkError ? (
                                    <span className="text-warning">{checkError}</span>
                                ) : validation?.valid ? (
                                    <span className="text-success">
                                        <span className="iconify lucide--check mr-1 size-4 align-middle"></span>
                                        Condición válida
                                    </span>
                                ) : validation?.error ? (
                                    <span className="text-error">
                                        {validation.error.line ? `Línea ${validation.error.line}: ` : ""}
                                        {validation.error.message}
                                    </span>
                                ) : null}
                            </span>
                            <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => setShowHelp(!showHelp)}>
                                <span className="iconify lucide--circle-help size-4"></span>
                                {showHelp ? "Ocultar ayuda" : "Ayuda"}
                            </button>
                        </div>
                    </FieldShell>
                    {showHelp && (
                        <div className="bg-base-200 rounded-box space-y-2 p-3 text-sm">
                            <p>
                                Se evalúa para cada alumno con sus calificaciones de la materia en otros periodos. La
                                última línea es la condición (verdadera o falsa); las anteriores pueden guardar valores
                                en variables.
                            </p>
                            <ul className="list-disc space-y-1 pl-5">
                                <li>
                                    <code>C__4</code> calificación del periodo 4, <code>F__4</code> faltas,{" "}
                                    <code>L__4</code> letra o marca especial (p. ej. <code>&quot;EX&quot;</code>),{" "}
                                    <code>D</code>, <code>E1</code>–<code>E3</code>, <code>N</code> los demás campos.
                                </li>
                                <li>
                                    Rangos: <code>SUMA(C__1:C__3)</code>, <code>PROM(…)</code>, <code>MAX</code>,{" "}
                                    <code>MIN</code>, <code>CONTAR</code>. Otra materia: <code>CLAVE!C__1</code>.
                                </li>
                                <li>
                                    Comparaciones <code>= &lt;&gt; &lt; &lt;= &gt; &gt;=</code>; se unen con{" "}
                                    <code>Y</code>, <code>O</code> y <code>NO</code> (Y se evalúa antes que O; usa
                                    paréntesis para agrupar). Textos entre comillas, sin distinguir mayúsculas.
                                </li>
                                <li>
                                    Datos del curso con <code>@</code>: <code>@grupo</code> (clave, p. ej.{" "}
                                    <code>&quot;PR1A&quot;</code>), <code>@grado</code>, <code>@nivel</code>,{" "}
                                    <code>@programa</code>, <code>@materia</code>, <code>@tipo_materia</code>,{" "}
                                    <code>@ciclo</code>, <code>@horas</code> (horas totales, un número). Por ejemplo{" "}
                                    <code>@grado = 1 Y F__4 &lt; 3</code>. Los de otra materia, con su clave:{" "}
                                    <code>MAT!@horas</code>.
                                </li>
                                <li>Un valor vacío hace falsa la comparación; VACIO(x) y VALOR(x; 0) lo manejan.</li>
                            </ul>
                            <pre className="bg-base-100 rounded p-2 font-mono text-xs">{EXAMPLE}</pre>
                        </div>
                    )}
                </div>
            )}
        </FormSection>
    );
}
