"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { PageTitle } from "@/components/PageTitle";
import { getApiErrorMessage } from "@/lib/apiError";
import { ConsolidationReport, consolidateHistory } from "@/services/academicHistory.service";
import { RecordIssue, getRecordIssues } from "@/services/academicRecord.service";

import { ErrorAlert, SelectField } from "../components/FormFields";
import { groupLabel, useAcademicYearOptions, useCoreGroups } from "../hooks/useCoreGroups";

const ISSUE_LABELS: Record<string, string> = {
    HISTORY_EDITED_DIFFERS: "Editado a mano; el registro trae otro valor",
    HISTORY_EDITED_GONE: "Editado a mano; el registro ya no lo tiene",
};

const shown = (values?: Record<string, unknown>) =>
    values
        ? Object.entries(values)
              .map(
                  ([key, value]) =>
                      `${key === "mark" ? "calificación" : key === "status" ? "estatus" : key}: ${value ?? "—"}`,
              )
              .join(", ")
        : "";

function Stat({ title, value }: { title: string; value: number }) {
    return (
        <div className="stat">
            <div className="stat-title">{title}</div>
            <div className="stat-value text-2xl">{value}</div>
        </div>
    );
}

// The history's issues of the year: attempts edited by hand that the
// record no longer agrees with (the consolidation left them as they are).
function HistoryIssues({ yearValue, reloadKey }: { yearValue: string; reloadKey: number }) {
    const [issues, setIssues] = useState<RecordIssue[]>([]);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setIssues([]);
        setError(null);
        if (!yearValue) return;
        getRecordIssues(yearValue)
            .then((found) => setIssues(found.filter((issue) => issue.source === "HISTORY")))
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar las diferencias")));
    }, [yearValue, reloadKey]);

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <h3 className="font-medium">Diferencias con lo editado a mano</h3>
                <p className="text-base-content/70 text-sm">
                    Intentos corregidos a mano en el historial que ya no coinciden con las calificaciones. La
                    consolidación los respeta; desde el historial del alumno puedes dejar la corrección o volver a lo
                    que dicen las calificaciones.
                </p>
                <ErrorAlert message={error} />
                <div className="border-base-300 rounded-box overflow-x-auto border">
                    <table className="table-sm table">
                        <thead className="bg-base-200">
                            <tr>
                                <th>Alumno</th>
                                <th>Materia (curso)</th>
                                <th>Periodo</th>
                                <th>Diferencia</th>
                                <th>Calificaciones</th>
                                <th>Historial</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {issues.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="text-base-content/60 py-6 text-center">
                                        Sin diferencias.
                                    </td>
                                </tr>
                            ) : (
                                issues.map((issue) => {
                                    const detail = issue.detail as Record<string, unknown>;
                                    return (
                                        <tr key={issue.id}>
                                            <td className="font-mono text-xs">{issue.person_id}</td>
                                            <td className="text-xs">{issue.course_id}</td>
                                            <td>{issue.term_id}</td>
                                            <td className="text-xs">{ISSUE_LABELS[issue.type] ?? issue.type}</td>
                                            <td className="text-xs">
                                                {shown(detail.record as Record<string, unknown>)}
                                            </td>
                                            <td className="text-xs">
                                                {shown(detail.history as Record<string, unknown>)}
                                            </td>
                                            <td className="text-right">
                                                <Link
                                                    className="btn btn-ghost btn-xs"
                                                    href={`/apps/academic/history?person=${encodeURIComponent(issue.person_id ?? "")}`}>
                                                    Ver historial
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

// Consolidating a school year (or a group of it): each curriculum subject's
// final results go to the students' academic history: the FINAL term's grade
// as the ordinary attempt, each EXTRAORDINARIO term's as one more. First a
// preview, then the consolidation; it can be run again (what was edited by
// hand stays).
export default function HistoryConsolidationPage() {
    const { years, defaultYear, onYearChange, error: yearsError } = useAcademicYearOptions({ includePast: true });
    const { allGroups } = useCoreGroups();
    const [yearValue, setYearValue] = useState("");
    const [groupValue, setGroupValue] = useState("");
    const [report, setReport] = useState<ConsolidationReport | null>(null);
    const [running, setRunning] = useState<"preview" | "apply" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        if (!yearValue && defaultYear) setYearValue(defaultYear);
    }, [yearValue, defaultYear]);

    const groupOptions = useMemo(
        () =>
            [...allGroups]
                .sort((a, b) => a.academic_group_key.localeCompare(b.academic_group_key))
                .map((group) => ({ value: group.academic_group_key, label: groupLabel(group) })),
        [allGroups],
    );

    useEffect(() => {
        setReport(null);
        setMessage(null);
    }, [yearValue, groupValue]);

    const run = useCallback(
        async (dryRun: boolean) => {
            if (!yearValue) return;
            try {
                setRunning(dryRun ? "preview" : "apply");
                setError(null);
                setMessage(null);
                const result = await consolidateHistory({
                    academic_year_id: yearValue,
                    group_id: groupValue || null,
                    dry_run: dryRun,
                });
                setReport(result);
                if (!dryRun) {
                    setMessage(`Historial consolidado: ${result.students} alumnos`);
                    setReloadKey((key) => key + 1);
                }
            } catch (err) {
                setError(getApiErrorMessage(err, "Error al consolidar el historial"));
            } finally {
                setRunning(null);
            }
        },
        [yearValue, groupValue],
    );

    return (
        <>
            <PageTitle title="Consolidar historial académico" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <p className="text-base-content/70 text-sm">
                            Pasa al historial académico la calificación final de cada materia: la del periodo final como
                            intento ordinario y la de cada periodo extraordinario como un intento más. Se puede volver a
                            correr: actualiza lo que cambió y respeta lo corregido a mano. El cierre de ciclo ya lo hace
                            al cerrar; aquí es para los ciclos cerrados antes de eso o si la del cierre falló.
                        </p>
                        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-4">
                            <SelectField
                                label="Ciclo escolar"
                                value={yearValue}
                                options={years}
                                onChange={onYearChange(setYearValue)}
                                placeholder="Selecciona un ciclo"
                            />
                            <SelectField
                                label="Grupo"
                                value={groupValue}
                                options={groupOptions}
                                onChange={setGroupValue}
                                placeholder="Todos los grupos"
                            />
                            <button
                                type="button"
                                className="btn btn-outline"
                                disabled={!yearValue || running !== null}
                                onClick={() => run(true)}>
                                {running === "preview" ? (
                                    <span className="loading loading-spinner loading-sm"></span>
                                ) : (
                                    <span className="iconify lucide--eye size-4"></span>
                                )}
                                Vista previa
                            </button>
                        </div>
                        <ErrorAlert message={yearsError ?? error} />
                        {message && (
                            <div className="alert alert-success mt-3">
                                <span className="iconify lucide--check-circle size-5"></span>
                                <div>{message}</div>
                            </div>
                        )}

                        {report && (
                            <div className="mt-4">
                                <div className="text-base-content/70 mb-2 text-sm">
                                    {report.dry_run ? "Vista previa (todavía no se aplica)" : "Aplicado"} ·{" "}
                                    {report.students} alumnos
                                </div>
                                <div className="stats stats-vertical md:stats-horizontal mb-3 w-full shadow">
                                    <Stat title="Intentos nuevos" value={report.attempts_created} />
                                    <Stat title="Intentos que cambian" value={report.attempts_updated} />
                                    <Stat title="Intentos que se quitan" value={report.attempts_deleted} />
                                    <Stat title="Sin cambios" value={report.attempts_unchanged} />
                                    <Stat title="Corregidos a mano (se respetan)" value={report.edited_kept} />
                                </div>
                                <div className="stats stats-vertical md:stats-horizontal mb-3 w-full shadow">
                                    <Stat title="Materias nuevas en el historial" value={report.history_created} />
                                    <Stat title="Materias que cambian" value={report.history_updated} />
                                    <Stat title="Materias que se quitan" value={report.history_deleted} />
                                    <Stat title="Fijadas a mano (se respetan)" value={report.history_edited_kept} />
                                </div>
                                {report.dry_run && (
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        disabled={running !== null}
                                        onClick={() => run(false)}>
                                        {running === "apply" ? (
                                            <span className="loading loading-spinner loading-sm"></span>
                                        ) : (
                                            <span className="iconify lucide--book-check size-4"></span>
                                        )}
                                        Consolidar
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <HistoryIssues yearValue={yearValue} reloadKey={reloadKey} />
            </div>
        </>
    );
}
