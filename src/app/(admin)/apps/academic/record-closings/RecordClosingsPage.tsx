"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { PageTitle } from "@/components/PageTitle";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    Closing,
    ClosingIssue,
    ClosingReport,
    Reconciliation,
    RecordIssue,
    RecordScope,
    closeAcademicRecords,
    getClosings,
    getReconciliation,
    getRecordIssues,
    reopenClosing,
    requestReconciliation,
} from "@/services/academicRecord.service";

import { ErrorAlert, SelectField } from "../components/FormFields";
import { groupLabel, useAcademicYearOptions, useCoreGroups } from "../hooks/useCoreGroups";
import { CorrectionsCard } from "./CorrectionsCard";

const SCOPES = [
    { value: "ROOTS", label: "Materias (sin submaterias)" },
    { value: "FULL", label: "Completo (submaterias, aspectos y registros)" },
];

const ISSUE_LABELS: Record<string, string> = {
    RECALC_PENDING: "Periodos calculados pendientes",
    RECALC_FAILED: "Periodos que no se pudieron calcular",
    MISSING_GRADE: "Sin calificación",
    NO_SCALE: "Sin escala",
};

const formatDate = (value: string | null) => (value ? new Date(value).toLocaleString() : "");

function IssueList({ title, issues, tone }: { title: string; issues: ClosingIssue[]; tone: "error" | "warning" }) {
    const [open, setOpen] = useState(false);
    if (issues.length === 0) return null;
    const byType = issues.reduce<Record<string, number>>((acc, issue) => {
        acc[issue.type] = (acc[issue.type] ?? 0) + 1;
        return acc;
    }, {});
    return (
        <div className={`alert alert-${tone} mb-3 items-start`}>
            <span
                className={`iconify ${tone === "error" ? "lucide--circle-x" : "lucide--alert-triangle"} size-5`}></span>
            <div className="flex-1">
                <div className="font-medium">
                    {title}:{" "}
                    {Object.entries(byType)
                        .map(([type, count]) => `${ISSUE_LABELS[type] ?? type} (${count})`)
                        .join(", ")}
                </div>
                <button type="button" className="btn btn-link btn-xs px-0" onClick={() => setOpen(!open)}>
                    {open ? "Ocultar detalle" : "Ver detalle"}
                </button>
                {open && (
                    <ul className="mt-1 max-h-64 list-disc overflow-y-auto pl-5 text-sm">
                        {issues.map((issue, i) => (
                            <li key={i}>
                                {issue.person_id ? `${issue.person_id} · ` : ""}
                                {issue.message}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

const RECONCILIATION_STATUS: Record<string, string> = {
    EN_COLA: "En cola",
    EN_PROCESO: "En proceso",
    TERMINADO: "Terminada",
    FALLIDO: "Falló",
};

// The year's reconciliation with the grades (in the background): the
// students whose record differs are synced again. Polls while it runs.
function ReconciliationCard({ yearValue }: { yearValue: string }) {
    const [reconciliation, setReconciliation] = useState<Reconciliation | null>(null);
    const [error, setError] = useState<string | null>(null);
    const running = reconciliation?.status === "EN_COLA" || reconciliation?.status === "EN_PROCESO";

    const load = useCallback(async () => {
        if (!yearValue) return;
        try {
            setReconciliation(await getReconciliation(yearValue));
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo consultar la reconciliación"));
        }
    }, [yearValue]);

    useEffect(() => {
        setReconciliation(null);
        setError(null);
        load();
    }, [load]);

    useEffect(() => {
        if (!running) return;
        const timer = setInterval(load, 3000);
        return () => clearInterval(timer);
    }, [running, load]);

    const start = async () => {
        try {
            setError(null);
            setReconciliation(await requestReconciliation(yearValue));
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo iniciar la reconciliación"));
        }
    };

    const r = reconciliation;
    const differences = (r?.different ?? 0) + (r?.missing_in_core ?? 0) + (r?.only_in_core ?? 0);
    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="font-medium">Reconciliación con las calificaciones</h3>
                        <p className="text-base-content/70 text-sm">
                            Compara el historial con las calificaciones capturadas y vuelve a sincronizar a los alumnos
                            que difieren. Corre en segundo plano.
                        </p>
                    </div>
                    <button type="button" className="btn btn-outline" disabled={!yearValue || running} onClick={start}>
                        {running ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : (
                            <span className="iconify lucide--refresh-cw size-4"></span>
                        )}
                        Reconciliar
                    </button>
                </div>
                <ErrorAlert message={error} />
                {r?.status && (
                    <div className="text-sm">
                        <div>
                            <span className="font-medium">{RECONCILIATION_STATUS[r.status] ?? r.status}</span>
                            {r.mode === "AUTO" ? " (automática)" : ""}
                            {r.finished_at
                                ? ` · ${formatDate(r.finished_at)}`
                                : r.started_at
                                  ? ` · desde ${formatDate(r.started_at)}`
                                  : r.requested_at
                                    ? ` · ${formatDate(r.requested_at)}`
                                    : ""}
                        </div>
                        {r.status === "FALLIDO" && <div className="text-error">{r.error}</div>}
                        {r.checked !== undefined && r.status !== "EN_COLA" && (
                            <div className="text-base-content/70">
                                {r.checked} de {r.students} alumnos revisados · {r.matching} coinciden · {differences}{" "}
                                con diferencias ({r.different} distintos, {r.missing_in_core} sin historial,{" "}
                                {r.only_in_core} solo en el historial) · {r.queued} enviados a sincronizar
                                {r.closed_different
                                    ? ` · ${r.closed_different} con el ciclo cerrado (ver incidencias)`
                                    : ""}
                                {r.skipped_busy ? ` · ${r.skipped_busy} omitidos por tener cambios en curso` : ""}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

const RECORD_ISSUE_LABELS: Record<string, string> = {
    CHANGED_AFTER_CLOSE: "Cambios después del cierre",
    TERM_CLOSE_BLOCKED: "Periodos que no se pudieron cerrar automáticamente",
};

// The year's open issues of the record: changes the closed terms didn't
// take (applied as corrections, CorrectionsCard) and the rest (terms the
// automatic closing couldn't close, tried again every day; the history's).
// Reloaded with the closings.
function IssuesCard({ yearValue, closings }: { yearValue: string; closings: Closing[] }) {
    const [all, setAll] = useState<RecordIssue[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        if (!yearValue) return;
        getRecordIssues(yearValue)
            .then((data) => {
                setAll(data);
                setError(null);
            })
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar las incidencias")));
    }, [yearValue, closings, reloadKey]);

    const corrections = useMemo(() => all.filter((issue) => issue.type === "CHANGED_AFTER_CLOSE"), [all]);
    const issues = useMemo(() => all.filter((issue) => issue.type !== "CHANGED_AFTER_CLOSE"), [all]);
    const correctionsCard = <CorrectionsCard issues={corrections} onApplied={() => setReloadKey((key) => key + 1)} />;

    if (!error && issues.length === 0) return correctionsCard;
    const byType = issues.reduce<Record<string, number>>((acc, issue) => {
        acc[issue.type] = (acc[issue.type] ?? 0) + 1;
        return acc;
    }, {});
    return (
        <>
            {correctionsCard}
            <div className="card bg-base-100 shadow-lg">
                <div className="card-body">
                    <h3 className="font-medium">Incidencias del historial</h3>
                    <ErrorAlert message={error} />
                    <div className="text-sm">
                        {Object.entries(byType)
                            .map(([type, count]) => `${RECORD_ISSUE_LABELS[type] ?? type} (${count})`)
                            .join(", ")}
                    </div>
                    <button
                        type="button"
                        className="btn btn-link btn-xs self-start px-0"
                        onClick={() => setOpen(!open)}>
                        {open ? "Ocultar detalle" : "Ver detalle"}
                    </button>
                    {open && (
                        <ul className="max-h-64 list-disc overflow-y-auto pl-5 text-sm">
                            {issues.map((issue) => (
                                <li key={issue.id}>
                                    {[
                                        issue.term_id && `Periodo ${issue.term_id}`,
                                        issue.academic_stage_id && `etapa ${issue.academic_stage_id}`,
                                        issue.person_id && `alumno ${issue.person_id}`,
                                        issue.course_id,
                                        issue.detail?.message,
                                        ...(issue.detail?.issues ?? []).slice(0, 3).map((i) => i.message ?? i.type),
                                    ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </>
    );
}

// Closing a school year (or a group of it) fixes its grades in the academic
// record (core): first a preview of what it would do and what keeps it
// from being closed, then the closing (which consolidates the academic
// history). Terms still open keep taking their grades after it; later
// changes of closed terms are applied as corrections (CorrectionsCard). A
// closing can still be reopened (with a reason).
export default function RecordClosingsPage() {
    const { years, defaultYear, error: yearsError } = useAcademicYearOptions();
    const { allGroups } = useCoreGroups();
    const [yearValue, setYearValue] = useState("");
    const [groupValue, setGroupValue] = useState("");
    // the record keeps the whole trees (course-graph syncs them FULL)
    const [scope, setScope] = useState<RecordScope>("FULL");
    const [force, setForce] = useState(false);
    const [report, setReport] = useState<ClosingReport | null>(null);
    const [closings, setClosings] = useState<Closing[]>([]);
    const [running, setRunning] = useState<"preview" | "close" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [reopening, setReopening] = useState<Closing | null>(null);
    const [reason, setReason] = useState("");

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

    const loadClosings = useCallback(async () => {
        if (!yearValue) return;
        try {
            setClosings(await getClosings(yearValue));
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudieron cargar los cierres"));
        }
    }, [yearValue]);

    useEffect(() => {
        setReport(null);
        setMessage(null);
        loadClosings();
    }, [loadClosings, groupValue, scope]);

    const run = async (dryRun: boolean) => {
        if (!yearValue) return;
        try {
            setRunning(dryRun ? "preview" : "close");
            setError(null);
            setMessage(null);
            const result = await closeAcademicRecords({
                academic_year_id: yearValue,
                group_id: groupValue || null,
                scope,
                dry_run: dryRun,
                force: !dryRun && force,
            });
            setReport(result);
            if (!dryRun) {
                const history = result.history;
                const historyText = !history
                    ? ""
                    : history.error
                      ? ""
                      : `. Historial académico consolidado: ${history.attempts_created ?? 0} intentos nuevos, ` +
                        `${history.attempts_updated ?? 0} actualizados`;
                setMessage(
                    result.status === "CERRADO"
                        ? `Cierre ${result.closing_id} aplicado: ${result.students} alumnos${historyText}`
                        : "No se cerró: hay problemas que lo impiden",
                );
                if (history?.error) {
                    setError(`${history.error}. Puedes correrla desde "Consolidar historial".`);
                }
                await loadClosings();
            }
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al procesar el cierre"));
        } finally {
            setRunning(null);
        }
    };

    const confirmReopen = async () => {
        if (!reopening) return;
        try {
            const result = await reopenClosing(reopening.id, reason.trim());
            setMessage(`Cierre ${result.closing_id} reabierto: ${result.students} alumnos`);
            setReopening(null);
            setReason("");
            await loadClosings();
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo reabrir el cierre"));
        }
    };

    const blocked = (report?.blocking.length ?? 0) > 0;
    const previewed = report?.dry_run === true;

    return (
        <>
            <PageTitle title="Cierre de ciclo" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <p className="text-base-content/70 text-sm">
                            Fija las calificaciones del ciclo en el historial académico. Primero revisa la vista previa:
                            lo que impide cerrar y lo que conviene revisar.
                        </p>
                        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-4">
                            <SelectField
                                label="Ciclo escolar"
                                value={yearValue}
                                options={years}
                                onChange={setYearValue}
                                placeholder="Selecciona un ciclo"
                            />
                            <SelectField
                                label="Grupo"
                                value={groupValue}
                                options={groupOptions}
                                onChange={setGroupValue}
                                placeholder="Todos los grupos"
                            />
                            <SelectField
                                label="Detalle"
                                value={scope}
                                options={SCOPES}
                                onChange={(value) => setScope((value || "FULL") as RecordScope)}
                                placeholder="Completo (submaterias, aspectos y registros)"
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
                                <div className="stats stats-vertical md:stats-horizontal mb-3 w-full shadow">
                                    <div className="stat">
                                        <div className="stat-title">Alumnos</div>
                                        <div className="stat-value text-2xl">{report.students}</div>
                                    </div>
                                    <div className="stat">
                                        <div className="stat-title">Nuevas</div>
                                        <div className="stat-value text-2xl">{report.created}</div>
                                    </div>
                                    <div className="stat">
                                        <div className="stat-title">Por cerrar o actualizar</div>
                                        <div className="stat-value text-2xl">{report.updated}</div>
                                    </div>
                                    <div className="stat">
                                        <div className="stat-title">Ya cerradas sin cambios</div>
                                        <div className="stat-value text-2xl">{report.unchanged}</div>
                                    </div>
                                    <div className="stat">
                                        <div className="stat-title">Ya no existen</div>
                                        <div className="stat-value text-2xl">{report.deleted}</div>
                                    </div>
                                </div>
                                <IssueList title="Impiden cerrar" issues={report.blocking} tone="error" />
                                <IssueList title="Para revisar" issues={report.warnings} tone="warning" />
                                {previewed && (
                                    <div className="flex flex-wrap items-center gap-4">
                                        {blocked && (
                                            <label className="label cursor-pointer gap-2 text-sm">
                                                <input
                                                    type="checkbox"
                                                    className="checkbox checkbox-sm"
                                                    checked={force}
                                                    onChange={(e) => setForce(e.target.checked)}
                                                />
                                                Cerrar aunque haya problemas que lo impiden
                                            </label>
                                        )}
                                        <button
                                            type="button"
                                            className="btn btn-primary"
                                            disabled={running !== null || (blocked && !force)}
                                            onClick={() => run(false)}>
                                            {running === "close" ? (
                                                <span className="loading loading-spinner loading-sm"></span>
                                            ) : (
                                                <span className="iconify lucide--lock size-4"></span>
                                            )}
                                            Cerrar
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <ReconciliationCard yearValue={yearValue} />

                <IssuesCard yearValue={yearValue} closings={closings} />

                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <h3 className="font-medium">Cierres del ciclo</h3>
                        <div className="border-base-300 rounded-box overflow-x-auto border">
                            <table className="table-sm table">
                                <thead className="bg-base-200">
                                    <tr>
                                        <th>#</th>
                                        <th>Alcance</th>
                                        <th>Detalle</th>
                                        <th className="text-right">Alumnos</th>
                                        <th>Cerró</th>
                                        <th>Estado</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {closings.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="text-base-content/60 py-6 text-center">
                                                Sin cierres en este ciclo.
                                            </td>
                                        </tr>
                                    ) : (
                                        closings.map((closing) => (
                                            <tr key={closing.id}>
                                                <td>{closing.id}</td>
                                                <td>
                                                    {closing.term_id
                                                        ? `Periodo ${closing.term_id}${closing.academic_stage_id ? ` · etapa ${closing.academic_stage_id}` : ""}`
                                                        : closing.group_id
                                                          ? `Grupo ${closing.group_id}`
                                                          : closing.person_id
                                                            ? `Alumno ${closing.person_id}`
                                                            : "Todo el ciclo"}
                                                </td>
                                                <td>{closing.scope === "FULL" ? "Completo" : "Materias"}</td>
                                                <td className="text-right tabular-nums">{closing.students}</td>
                                                <td className="text-xs">
                                                    {formatDate(closing.created)}
                                                    {closing.mode === "AUTO"
                                                        ? ` · por fecha${closing.term_closing_time ? ` (${closing.term_closing_time})` : ""}`
                                                        : closing.created_by
                                                          ? ` · ${closing.created_by}`
                                                          : ""}
                                                </td>
                                                <td className="text-xs">
                                                    {closing.status === "CERRADO" ? (
                                                        <span className="badge badge-success badge-sm">Cerrado</span>
                                                    ) : (
                                                        <span title={closing.reopen_reason ?? ""}>
                                                            <span className="badge badge-ghost badge-sm">
                                                                Reabierto
                                                            </span>{" "}
                                                            {formatDate(closing.reopened_at)}
                                                            {closing.reopen_reason ? ` · ${closing.reopen_reason}` : ""}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="text-right">
                                                    {/* a term opens and closes with its dates */}
                                                    {closing.status === "CERRADO" && !closing.term_id && (
                                                        <button
                                                            type="button"
                                                            className="btn btn-ghost btn-xs"
                                                            onClick={() => setReopening(closing)}>
                                                            Reabrir
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>

            {reopening && (
                <dialog className="modal modal-open">
                    <div className="modal-box">
                        <h3 className="text-lg font-medium">Reabrir el cierre {reopening.id}</h3>
                        <p className="text-base-content/70 mt-2 text-sm">
                            Los cambios posteriores en las calificaciones volverán a llegar al historial y quedarán
                            registrados en su bitácora.
                        </p>
                        <textarea
                            className="textarea textarea-bordered mt-3 w-full"
                            placeholder="Motivo"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                        <div className="modal-action">
                            <button type="button" className="btn btn-ghost" onClick={() => setReopening(null)}>
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className="btn btn-warning"
                                disabled={reason.trim().length < 3}
                                onClick={confirmReopen}>
                                Reabrir
                            </button>
                        </div>
                    </div>
                    <div className="modal-backdrop" onClick={() => setReopening(null)}></div>
                </dialog>
            )}
        </>
    );
}
