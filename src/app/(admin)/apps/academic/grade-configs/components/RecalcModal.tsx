"use client";

import { RecalcState } from "../hooks/useGradeConfigForm";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

interface RecalcModalProps {
    recalc: RecalcState | null;
    onRecalc: () => void;
    onFinish: () => void;
}

// After saving a config: the grades it applies to can be recalculated with
// it now (otherwise they change only when grades are captured again).
export function RecalcModal({ recalc, onRecalc, onFinish }: RecalcModalProps) {
    if (!recalc) return null;
    const { phase, counted, result, error } = recalc;
    const running = phase === "running";

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-md">
                <h3 className="text-lg font-bold">
                    {phase === "done" ? "Calificaciones recalculadas" : "¿Recalcular calificaciones?"}
                </h3>
                <div className="text-base-content/70 space-y-3 py-4">
                    {phase === "done" && result ? (
                        <div className="alert alert-success">
                            <span className="iconify lucide--check-circle size-5"></span>
                            <div>
                                Se recalcularon {plural(result.grades, "calificación", "calificaciones")} de{" "}
                                {plural(result.courses, "curso", "cursos")} (
                                {plural(result.students, "alumno", "alumnos")}) y las de los cursos superiores.
                                {!!result.failed && (
                                    <div className="text-warning mt-1">
                                        {plural(result.failed, "no se pudo", "no se pudieron")} recalcular.
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <>
                            <p>
                                La configuración se guardó. Se aplica a{" "}
                                <strong>
                                    {plural(counted.grades, "calificación calculada", "calificaciones calculadas")}
                                </strong>{" "}
                                de {plural(counted.courses, "curso", "cursos")} (
                                {plural(counted.students, "alumno", "alumnos")}), calculadas con la configuración
                                anterior.
                            </p>
                            <p>
                                Recalcularlas ahora las ajusta a la nueva (redondeo, escala…). Si no, cambian solo
                                cuando se vuelva a capturar. Las calificaciones capturadas no se modifican.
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
