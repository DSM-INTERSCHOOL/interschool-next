"use client";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export interface FormulaRecalcState {
    phase: "ask" | "running" | "done" | "error";
    // What was saved ("La fórmula se guardó", "El periodo se guardó").
    saved: string;
    // Grades of (course, student) that would be calculated, and in how many terms.
    evaluated: number;
    terms: number;
    result?: {
        saved: number;
        failed: number;
        errors: { course_id: string; person_id: string; message: string; cleared?: boolean }[];
    };
    error?: string;
}

interface FormulaRecalcModalProps {
    recalc: FormulaRecalcState | null;
    onRecalc: () => void;
    onFinish: () => void;
}

// After saving a formula (or a term in formula mode): the grades of the terms
// that use it can be calculated with it now (otherwise they change only when
// a grade they read is captured again).
export function FormulaRecalcModal({ recalc, onRecalc, onFinish }: FormulaRecalcModalProps) {
    if (!recalc) return null;
    const { phase, evaluated, terms, result, error, saved } = recalc;
    const running = phase === "running";

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-lg">
                <h3 className="text-lg font-bold">
                    {phase === "done" ? "Calificaciones recalculadas" : "¿Recalcular calificaciones?"}
                </h3>
                <div className="text-base-content/70 space-y-3 py-4">
                    {phase === "done" && result ? (
                        <>
                            <div className="alert alert-success">
                                <span className="iconify lucide--check-circle size-5"></span>
                                <div>
                                    Se calcularon {plural(result.saved, "calificación", "calificaciones")} con la
                                    fórmula, y las de los periodos que dependen de ellas.
                                </div>
                            </div>
                            {result.failed > 0 && (
                                <div className="alert alert-warning block text-sm">
                                    <div className="font-semibold">
                                        {plural(result.failed, "no se pudo", "no se pudieron")} calcular (quedan sin
                                        calificación):
                                    </div>
                                    <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">
                                        {result.errors.map((item, i) => (
                                            <li key={i}>
                                                <span className="font-mono">{item.course_id}</span> · alumno{" "}
                                                {item.person_id}: {item.message}
                                                {item.cleared ? " (se borró la calificación que tenía)" : ""}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            <p>
                                {saved}. Se puede calcular ahora con la fórmula{" "}
                                <strong>{plural(evaluated, "calificación", "calificaciones")}</strong> (cada alumno en
                                cada curso con calificaciones del nivel)
                                {terms > 1 ? ` de ${terms} periodos` : ""}.
                            </p>
                            <p>
                                Si no, cambian solo cuando se vuelva a capturar una calificación que la fórmula lea. Las
                                calificaciones capturadas no se modifican.
                            </p>
                            {phase === "error" && <div className="alert alert-error">{error}</div>}
                        </>
                    )}
                </div>
                <div className="modal-action">
                    {phase === "done" ? (
                        <button className="btn btn-primary" onClick={onFinish}>
                            Continuar
                        </button>
                    ) : (
                        <>
                            <button className="btn btn-ghost" onClick={onFinish} disabled={running}>
                                No recalcular
                            </button>
                            <button className="btn btn-primary" onClick={onRecalc} disabled={running}>
                                {running && <span className="loading loading-spinner loading-sm"></span>}
                                {running ? "Recalculando..." : "Recalcular"}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
