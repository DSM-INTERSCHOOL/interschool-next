"use client";

import { FormulaHelp } from "@/interfaces/IFormula";

import { FORMULA_FIELDS } from "../constants";

interface FormulaHelpPanelProps {
    help: FormulaHelp | null;
    onInsert: (text: string) => void;
}

// How formulas are written; a click on a field or function writes it in the
// editor.
export function FormulaHelpPanel({ help, onInsert }: FormulaHelpPanelProps) {
    return (
        <div className="bg-base-200/60 rounded-box space-y-4 p-4 text-sm">
            <div>
                <h4 className="mb-1 font-semibold">Campos</h4>
                <div className="flex flex-wrap gap-1">
                    {FORMULA_FIELDS.map(({ code, label }) => (
                        <button
                            key={code}
                            type="button"
                            className="badge badge-outline hover:badge-primary cursor-pointer"
                            title={`Insertar ${code}__`}
                            onClick={() => onInsert(`${code}__`)}>
                            <span className="font-mono">{code}</span> {label}
                        </button>
                    ))}
                </div>
            </div>
            {!!help?.attributes?.length && (
                <div>
                    <h4 className="mb-1 font-semibold">Datos del curso</h4>
                    <div className="flex flex-wrap gap-1">
                        {help.attributes.map((attribute) => (
                            <button
                                key={attribute.name}
                                type="button"
                                className="badge badge-outline hover:badge-primary cursor-pointer font-mono"
                                title={`${attribute.description} Insertar ${attribute.name}`}
                                onClick={() => onInsert(attribute.name)}>
                                {attribute.name}
                            </button>
                        ))}
                    </div>
                    <div className="text-base-content/60 mt-1 text-xs">
                        Del grupo y curso que se calcula, igual en todos los periodos:{" "}
                        <code>SI(@grado = 1, PROM(C__1:C__3), C__3)</code>, <code>@grupo = &quot;PR1A&quot;</code>. Los
                        de otra materia, con su clave como las calificaciones:{" "}
                        <code>PONDERADO(MAT!C__1, MAT!@horas, ESP!C__1, ESP!@horas)</code>.
                    </div>
                </div>
            )}
            <div>
                <h4 className="mb-1 font-semibold">Cómo se escribe</h4>
                <ul className="text-base-content/80 list-disc space-y-1 pl-5">
                    <li>
                        Una asignación por línea: <code>nombre = expresión</code>. Asignar <code>C</code>,{" "}
                        <code>F</code>, <code>D</code>, <code>E1</code>–<code>E3</code>, <code>N</code> (nota) o{" "}
                        <code>R</code> (retroalimentación) da ese campo del resultado; los campos que no se asignan
                        quedan vacíos.
                    </li>
                    <li>
                        Campo de un periodo: <code>C__1</code>, <code>F__3</code>. Rango en el orden de los periodos:{" "}
                        <code>SUMA(C__1:C__5)</code>.
                    </li>
                    <li>
                        De otra materia del alumno en el mismo ciclo (en cualquier grupo): <code>BTALLER!C__1</code>; si
                        la clave lleva guion: <code>&apos;B3EFP-1&apos;!C__1</code>.
                    </li>
                    <li>
                        Operadores <code>+ - * / % ^</code>, <code>&amp;</code> para unir textos y comparaciones{" "}
                        <code>= &lt;&gt; &lt; &lt;= &gt; &gt;=</code>. Comentarios con <code>#</code>.
                    </li>
                    <li>
                        Textos entre comillas: <code>N = N__1 &amp; &quot; / &quot; &amp; N__2</code>,{" "}
                        <code>UNIR(N__1:N__4; &quot; | &quot;)</code> une los que tienen valor y{" "}
                        <code>CONTIENE(N__3, &quot;baja&quot;)</code> busca sin distinguir mayúsculas.
                    </li>
                    <li>
                        Vacíos: una operación con un valor vacío da vacío; una comparación, falso; SUMA, PROM, MAX, MIN,
                        CONTAR y PONDERADO no los toman. Usa <code>VACIO(x)</code> en condiciones y{" "}
                        <code>VALOR(x; 0)</code> para tomar 0.
                    </li>
                    <li>
                        Redondeo después de <code>;</code>: <code>PROM(C__1:C__3; HALF_UP, 1)</code> (HALF_UP, HALF_DOWN
                        o TRUNCATE y los decimales). La configuración del periodo redondea además la calificación final.
                    </li>
                </ul>
            </div>
            {!!help?.operators?.length && (
                <div>
                    <h4 className="mb-1 font-semibold">Operadores</h4>
                    <ul className="space-y-1">
                        {help.operators.map((operator) => (
                            <li key={operator.symbol} className="text-xs">
                                <code className="font-mono">{operator.symbol}</code>{" "}
                                <span className="text-base-content/70">{operator.description}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="text-base-content/50 mt-1 text-xs">De arriba abajo, del que se evalúa primero.</div>
                </div>
            )}
            <div>
                <h4 className="mb-1 font-semibold">Funciones</h4>
                {!help ? (
                    <span className="text-base-content/50">Cargando...</span>
                ) : (
                    <ul className="space-y-1.5">
                        {help.functions.map((fn) => (
                            <li key={fn.name}>
                                <button
                                    type="button"
                                    className="link link-hover link-primary font-mono text-xs"
                                    title={`Insertar ${fn.name}(`}
                                    onClick={() => onInsert(`${fn.name}(`)}>
                                    {fn.syntax}
                                </button>
                                <div className="text-base-content/70 text-xs">{fn.description}</div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
