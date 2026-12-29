"use client";

import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    HistoryAttempt,
    HistoryChange,
    HistoryEntry,
    PersonHistory,
    attemptTypeLabel,
    getHistoryChanges,
    getPersonHistory,
    recalculateHistoryEntry,
    restoreAttempt,
    voidAttempt,
} from "@/services/academicHistory.service";
import { searchCoreStudents } from "@/services/group-student.service";

import { ErrorAlert } from "../components/FormFields";
import { useAcademicYearOptions } from "../hooks/useCoreGroups";
import { StudentSearchField } from "../student-enrollments/components/StudentSearchField";
import { AttemptModal } from "./components/AttemptModal";
import { EntryModal } from "./components/EntryModal";
import { HistoryChanges } from "./components/HistoryChanges";
import { ReasonModal } from "./components/ReasonModal";
import { ModeBadge, StatusBadge, formatDate, shownMark } from "./lib";

// A subject of the history: its row (what the certificate shows) and its
// attempts. A subject can have attempts and no row (all of them voided).
interface SubjectHistory {
    key: string;
    curriculumId: string;
    curriculumName: string;
    subjectId: string;
    subjectName: string;
    entry: HistoryEntry | null;
    attempts: HistoryAttempt[];
}

const subjectKey = (values: { curriculum_id: string; subject_id: string }) =>
    `${values.curriculum_id}::${values.subject_id}`;

const bySubject = (history: PersonHistory): SubjectHistory[] => {
    const found = new Map<string, SubjectHistory>();
    const take = (values: HistoryEntry | HistoryAttempt) => {
        const key = subjectKey(values);
        if (!found.has(key))
            found.set(key, {
                key,
                curriculumId: values.curriculum_id,
                curriculumName: values.curriculum_name ?? values.curriculum_id,
                subjectId: values.subject_id,
                subjectName: values.subject_name ?? values.subject_id,
                entry: null,
                attempts: [],
            });
        return found.get(key)!;
    };
    history.history.forEach((entry) => (take(entry).entry = entry));
    history.attempts.forEach((attempt) => take(attempt).attempts.push(attempt));
    return [...found.values()].sort(
        (a, b) =>
            a.curriculumName.localeCompare(b.curriculumName, "es") ||
            String(a.entry?.academic_year_id ?? a.attempts[0]?.academic_year_id ?? "").localeCompare(
                String(b.entry?.academic_year_id ?? b.attempts[0]?.academic_year_id ?? ""),
            ) ||
            a.subjectName.localeCompare(b.subjectName, "es"),
    );
};

type Pending =
    | { kind: "void" | "restore"; attempt: HistoryAttempt }
    | { kind: "recalculate"; entry: HistoryEntry }
    | null;

// A student's academic history: one row per curriculum subject (the final
// result a certificate shows, with its approval mode) and, opened, every
// attempt it had. Attempts can be captured by hand (a subject studied
// elsewhere, a revalidation), corrected or voided, and a row set by hand;
// everything asks a reason and goes to the log.
export default function HistoryPage() {
    const searchParams = useSearchParams();
    const { years } = useAcademicYearOptions({ includePast: true });
    const [student, setStudent] = useState<CoreStudentResult | null>(null);
    const [history, setHistory] = useState<PersonHistory | null>(null);
    const [changes, setChanges] = useState<HistoryChange[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [editingAttempt, setEditingAttempt] = useState<HistoryAttempt | null | "new">(null);
    const [editingEntry, setEditingEntry] = useState<HistoryEntry | null>(null);
    const [pending, setPending] = useState<Pending>(null);

    const personId = student?.person_internal_id ?? "";

    // ?person=<matrícula> (a link from the consolidation's differences)
    const linkedPerson = searchParams.get("person");
    useEffect(() => {
        if (!linkedPerson || student) return;
        searchCoreStudents(linkedPerson)
            .then((found) => {
                const exact = found.find((s) => s.person_internal_id === linkedPerson);
                if (exact) setStudent(exact);
            })
            .catch(() => undefined);
    }, [linkedPerson]);

    const load = useCallback(async () => {
        if (!personId) return;
        setLoading(true);
        setError(null);
        try {
            const [found, log] = await Promise.all([getPersonHistory(personId), getHistoryChanges(personId)]);
            setHistory(found);
            setChanges(log);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo cargar el historial del alumno"));
        } finally {
            setLoading(false);
        }
    }, [personId]);

    useEffect(() => {
        setHistory(null);
        setChanges([]);
        setExpanded(new Set());
        setMessage(null);
        load();
    }, [load]);

    const subjects = useMemo(() => (history ? bySubject(history) : []), [history]);
    const curriculums = useMemo(() => [...new Set(subjects.map((s) => s.curriculumName))], [subjects]);
    const subjectNames = useMemo(() => {
        const names = new Map<string, string>();
        history?.history.forEach((e) => names.set(`HISTORY:${e.id}`, e.subject_name ?? e.subject_id));
        history?.attempts.forEach((a) => names.set(`ATTEMPT:${a.id}`, a.subject_name ?? a.subject_id));
        return names;
    }, [history]);

    const toggle = (key: string) =>
        setExpanded((current) => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });

    const saved = async (text: string) => {
        setEditingAttempt(null);
        setEditingEntry(null);
        setPending(null);
        setMessage(text);
        await load();
    };

    const confirmPending = async (reason: string) => {
        if (!pending) return;
        try {
            if (pending.kind === "recalculate") await recalculateHistoryEntry(pending.entry.id, reason);
            else if (pending.kind === "void") await voidAttempt(pending.attempt.id, reason);
            else await restoreAttempt(pending.attempt.id, reason);
            await saved(
                pending.kind === "void"
                    ? "Intento anulado"
                    : pending.kind === "restore"
                      ? "Intento devuelto a las calificaciones"
                      : "Renglón devuelto a sus intentos",
            );
        } catch (err) {
            setPending(null);
            setError(getApiErrorMessage(err, "No se pudo aplicar el cambio"));
        }
    };

    const approved = subjects.filter((s) => s.entry?.status === "APROBADA").length;
    const failed = subjects.filter((s) => s.entry?.status === "REPROBADA").length;

    return (
        <>
            <PageTitle title="Historial académico" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
                            <StudentSearchField student={student} onSelect={setStudent} className="md:col-span-2" />
                            <button
                                type="button"
                                className="btn btn-outline"
                                disabled={!personId}
                                onClick={() => setEditingAttempt("new")}>
                                <span className="iconify lucide--plus size-4"></span>
                                Capturar intento
                            </button>
                        </div>
                        <ErrorAlert message={error} />
                        {message && (
                            <div className="alert alert-success mt-3">
                                <span className="iconify lucide--check-circle size-5"></span>
                                <div>{message}</div>
                            </div>
                        )}
                        {personId && history && !loading && (
                            <div className="text-base-content/70 mt-2 text-sm">
                                {subjects.length} materias · {approved} aprobadas · {failed} reprobadas
                            </div>
                        )}
                    </div>
                </div>

                {loading && <LoadingSpinner />}

                {personId && history && !loading && subjects.length === 0 && (
                    <div className="alert">
                        <span className="iconify lucide--info size-5"></span>
                        <div>
                            El alumno no tiene historial. Se forma al consolidar sus ciclos o capturando intentos a
                            mano.
                        </div>
                    </div>
                )}

                {curriculums.map((curriculumName) => (
                    <div key={curriculumName} className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <h3 className="font-medium">{curriculumName}</h3>
                            <div className="border-base-300 rounded-box overflow-x-auto border">
                                <table className="table-sm table">
                                    <thead className="bg-base-200">
                                        <tr>
                                            <th className="w-8"></th>
                                            <th>Materia</th>
                                            <th>Ciclo</th>
                                            <th className="text-right">Calificación</th>
                                            <th>Modo</th>
                                            <th>Estatus</th>
                                            <th>Fecha</th>
                                            <th className="text-right">Intentos</th>
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {subjects
                                            .filter((s) => s.curriculumName === curriculumName)
                                            .map((subject) => {
                                                const entry = subject.entry;
                                                const open = expanded.has(subject.key);
                                                return (
                                                    <Fragment key={subject.key}>
                                                        <tr className="hover">
                                                            <td>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-ghost btn-xs"
                                                                    onClick={() => toggle(subject.key)}
                                                                    title={open ? "Ocultar intentos" : "Ver intentos"}>
                                                                    <span
                                                                        className={`iconify size-4 ${open ? "lucide--chevron-down" : "lucide--chevron-right"}`}></span>
                                                                </button>
                                                            </td>
                                                            <td>
                                                                <div className="font-medium">{subject.subjectName}</div>
                                                                <div className="text-base-content/60 text-xs">
                                                                    {subject.subjectId}
                                                                    {entry?.official_subject_id
                                                                        ? ` · clave oficial ${entry.official_subject_id}`
                                                                        : ""}
                                                                </div>
                                                            </td>
                                                            <td className="text-xs">
                                                                {entry
                                                                    ? (entry.academic_year_name ??
                                                                      entry.academic_year_id)
                                                                    : ""}
                                                            </td>
                                                            <td className="text-right font-medium tabular-nums">
                                                                {entry ? shownMark(entry) : "—"}
                                                            </td>
                                                            <td>
                                                                <ModeBadge mode={entry?.approval_mode} />
                                                            </td>
                                                            <td>
                                                                <StatusBadge status={entry?.status} />
                                                                {entry?.edited && (
                                                                    <span
                                                                        className="badge badge-warning badge-sm ml-1"
                                                                        title="Fijado a mano: sus intentos no lo cambian">
                                                                        Fijado
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="text-xs">
                                                                {formatDate(entry?.obtained_date)}
                                                            </td>
                                                            <td className="text-right tabular-nums">
                                                                {entry?.attempts ?? 0}
                                                            </td>
                                                            <td className="text-right whitespace-nowrap">
                                                                {entry && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-ghost btn-xs"
                                                                        onClick={() => setEditingEntry(entry)}>
                                                                        Fijar
                                                                    </button>
                                                                )}
                                                                {entry?.edited && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-ghost btn-xs"
                                                                        onClick={() =>
                                                                            setPending({ kind: "recalculate", entry })
                                                                        }>
                                                                        Volver a sus intentos
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                        {open && (
                                                            <tr>
                                                                <td></td>
                                                                <td colSpan={8} className="bg-base-200/40">
                                                                    <AttemptsTable
                                                                        attempts={subject.attempts}
                                                                        shownId={entry?.attempt_id ?? null}
                                                                        onEdit={setEditingAttempt}
                                                                        onVoid={(attempt) =>
                                                                            setPending({ kind: "void", attempt })
                                                                        }
                                                                        onRestore={(attempt) =>
                                                                            setPending({ kind: "restore", attempt })
                                                                        }
                                                                    />
                                                                    {entry?.certificate_note && (
                                                                        <div className="text-base-content/70 mt-2 text-xs">
                                                                            Nota para el certificado:{" "}
                                                                            {entry.certificate_note}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </Fragment>
                                                );
                                            })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                ))}

                {personId && history && <HistoryChanges changes={changes} subjectNames={subjectNames} />}
            </div>

            {editingAttempt && personId && (
                <AttemptModal
                    personId={personId}
                    attempt={editingAttempt === "new" ? null : editingAttempt}
                    years={years.filter((year) => year.value !== "__more_years__")}
                    onSaved={() => saved(editingAttempt === "new" ? "Intento capturado" : "Intento corregido")}
                    onClose={() => setEditingAttempt(null)}
                />
            )}
            {editingEntry && (
                <EntryModal
                    entry={editingEntry}
                    onSaved={() => saved("Renglón fijado")}
                    onClose={() => setEditingEntry(null)}
                />
            )}
            {pending && (
                <ReasonModal
                    title={
                        pending.kind === "void"
                            ? "Anular el intento"
                            : pending.kind === "restore"
                              ? "Volver a las calificaciones"
                              : "Volver a sus intentos"
                    }
                    description={
                        pending.kind === "void"
                            ? "El intento se conserva pero deja de contar; la consolidación no lo vuelve a activar."
                            : pending.kind === "restore"
                              ? "Se deshace la corrección a mano: el intento toma de nuevo lo que dicen las calificaciones."
                              : "El renglón deja de estar fijado y vuelve a mostrar el último intento aprobado (o el último)."
                    }
                    confirmLabel={pending.kind === "void" ? "Anular" : "Confirmar"}
                    tone={pending.kind === "void" ? "error" : "warning"}
                    onConfirm={confirmPending}
                    onClose={() => setPending(null)}
                />
            )}
        </>
    );
}

interface AttemptsTableProps {
    attempts: HistoryAttempt[];
    shownId: number | null;
    onEdit: (attempt: HistoryAttempt) => void;
    onVoid: (attempt: HistoryAttempt) => void;
    onRestore: (attempt: HistoryAttempt) => void;
}

function AttemptsTable({ attempts, shownId, onEdit, onVoid, onRestore }: AttemptsTableProps) {
    return (
        <table className="table-xs table">
            <thead>
                <tr>
                    <th>Intento</th>
                    <th>Ciclo</th>
                    <th>Grupo</th>
                    <th>Periodo</th>
                    <th className="text-right">Calificación</th>
                    <th>Estatus</th>
                    <th>Fecha</th>
                    <th>Origen</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                {attempts.map((attempt) => (
                    <tr key={attempt.id} className={attempt.voided ? "opacity-50" : ""}>
                        <td>
                            {attemptTypeLabel(attempt.attempt_type)}
                            {attempt.id === shownId && (
                                <span className="badge badge-primary badge-xs ml-1" title="El que muestra el renglón">
                                    vale
                                </span>
                            )}
                        </td>
                        <td>{attempt.academic_year_name ?? attempt.academic_year_id}</td>
                        <td>{attempt.group_name ?? attempt.group_id ?? ""}</td>
                        <td>{attempt.term_id || "—"}</td>
                        <td className="text-right tabular-nums">{shownMark(attempt)}</td>
                        <td>
                            <StatusBadge status={attempt.status} />
                        </td>
                        <td>{formatDate(attempt.obtained_date)}</td>
                        <td>
                            {attempt.source === "CONSOLIDACION" ? "Calificaciones" : "Captura"}
                            {attempt.edited && attempt.source === "CONSOLIDACION" && (
                                <span className="badge badge-warning badge-xs ml-1">corregido</span>
                            )}
                            {attempt.voided && <span className="badge badge-ghost badge-xs ml-1">anulado</span>}
                            {(attempt.revalidation_number || attempt.revalidation_institution) && (
                                <div className="text-base-content/60">
                                    {[attempt.revalidation_number, attempt.revalidation_institution]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </div>
                            )}
                        </td>
                        <td className="text-right whitespace-nowrap">
                            {!attempt.voided && (
                                <>
                                    <button
                                        type="button"
                                        className="btn btn-ghost btn-xs"
                                        onClick={() => onEdit(attempt)}>
                                        Corregir
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-ghost btn-xs"
                                        onClick={() => onVoid(attempt)}>
                                        Anular
                                    </button>
                                </>
                            )}
                            {attempt.source === "CONSOLIDACION" && (attempt.edited || attempt.voided) && (
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-xs"
                                    onClick={() => onRestore(attempt)}>
                                    Volver a las calificaciones
                                </button>
                            )}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
