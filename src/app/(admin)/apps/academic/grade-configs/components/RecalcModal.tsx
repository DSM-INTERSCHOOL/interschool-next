"use client";

import { RecalcState } from "../hooks/useGradeConfigForm";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

interface RecalcModalProps {
    recalc: RecalcState | null;
    onRecalc: () => void;
    onFinish: () => void;
}

// After saving a config, or from its "Recalcular" button: the grades it
// applies to can be recalculated with it now (otherwise they change only when
// grades are captured again).
export function RecalcModal({ recalc, onRecalc, onFinish }: RecalcModalProps) {
    if (!recalc) return null;
    const { phase, counted, result, error, source } = recalc;
    const running = phase === "running";
    const counting = phase === "counting";
    const fromButton = source === "BUTTON";
    // nothing to recalculate (from the button; after saving it isn't asked)
    const nothing = fromButton && phase === "ask" && counted.grades === 0;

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
                    ) : counting ? (
                        <div className="flex items-center gap-2">
                            <span className="loading loading-spinner loading-sm"></span>
                            Contando las calificaciones calculadas a las que se aplica...
                        </div>
                    ) : nothing ? (
                        <p>
                            No hay calificaciones calculadas (de sub-cursos o de periodos calculados) a las que se
                            aplique esta configuración: no hay nada que recalcular.
                        </p>
                    ) : fromButton && phase === "error" && !counted.grades ? (
                        <div className="alert alert-error">{error}</div>
                    ) : (
                        <>
                            {fromButton ? (
                                <p>
                                    Se recalcularán con la configuración <strong>guardada</strong>{" "}
                                    {plural(counted.grades, "calificación calculada", "calificaciones calculadas")} de{" "}
                                    {plural(counted.courses, "curso", "cursos")} (
                                    {plural(counted.students, "alumno", "alumnos")}) y las de los cursos superiores. Si
                                    cambiaste algo en esta pantalla, primero actualiza la configuración.
                                </p>
                            ) : (
                                <p>
                                    La configuración se guardó. Se aplica a{" "}
                                    <strong>
                                        {plural(counted.grades, "calificación calculada", "calificaciones calculadas")}
                                    </strong>{" "}
                                    de {plural(counted.courses, "curso", "cursos")} (
                                    {plural(counted.students, "alumno", "alumnos")}), calculadas con la configuración
                                    anterior.
                                </p>
                            )}
                            <p>
                                Recalcularlas ahora las ajusta a la nueva (redondeo, escala…). Si no, cambian solo
                                cuando se vuelva a capturar. Las letras y marcas especiales capturadas ya toman su valor
                                nuevo (con lo calculado de ellas), y el expediente y los reportes se actualizan solos.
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
                    ) : nothing || counting || (fromButton && phase === "error" && !counted.grades) ? (
                        <button className="btn btn-ghost" onClick={onFinish} disabled={counting}>
                            Cerrar
                        </button>
                    ) : (
                        <>
                            <button className="btn btn-ghost" onClick={onFinish} disabled={running}>
                                {fromButton ? "Cancelar" : "No recalcular"}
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
