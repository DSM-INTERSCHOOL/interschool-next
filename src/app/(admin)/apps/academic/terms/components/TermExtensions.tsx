"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { StageTeacher, TermExtension, TermKey } from "@/interfaces/ITerm";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { createTermExtension, getStageTeachers, getTermExtensions, revokeTermExtension } from "@/services/term.service";

import { ConfirmModal } from "../../components/ConfirmModal";
import { ErrorAlert, FormSection, SelectField, TextField } from "../../components/FormFields";
import { formatDateTime, fromDateTimeInput, toDateTimeInput } from "../constants";

interface Props {
    termKey: TermKey;
    // the term's closing time ("YYYY-MM-DD HH:MM:SS"): an extension closes later
    closingTime: string;
}

interface Draft {
    personId: string;
    courseIds: string[];
    closingTime: string; // "YYYY-MM-DDTHH:MM"
    reason: string;
}

const emptyDraft = (closingTime: string): Draft => ({
    personId: "",
    courseIds: [],
    closingTime: toDateTimeInput(closingTime),
    reason: "",
});

// The term's capture extensions: a later closing time for some teachers, in
// all their courses of the term's stage or only in some. The term's dates
// bind only the teachers' capture; while an extension is in force the
// term isn't closed in the academic record either. Revoked, not deleted.
export function TermExtensions({ termKey, closingTime }: Props) {
    const [extensions, setExtensions] = useState<TermExtension[]>([]);
    const [teachers, setTeachers] = useState<StageTeacher[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [revoking, setRevoking] = useState<TermExtension | null>(null);
    const { academicYearId, academicStageId, termId, campusId } = termKey;

    const load = useCallback(async () => {
        const schoolId = getOrgConfig().schoolId;
        try {
            const [found, stageTeachers] = await Promise.all([
                getTermExtensions({
                    schoolId,
                    academicYearId,
                    academicStageId,
                    termId,
                    campusId,
                    includeRevoked: true,
                }),
                // only their courses that take this term (its campus's groups)
                getStageTeachers({ schoolId, academicYearId, academicStageId, campusId: campusId ?? "" }),
            ]);
            setExtensions(found);
            setTeachers(stageTeachers);
            setError(null);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudieron cargar las extensiones"));
        }
    }, [academicYearId, academicStageId, termId, campusId]);

    useEffect(() => {
        load();
    }, [load]);

    const courseNames = useMemo(() => {
        const names: Record<string, string> = {};
        for (const teacher of teachers)
            for (const course of teacher.courses)
                names[course.course_id] = course.group_id ? `${course.name} (${course.group_id})` : course.name;
        return names;
    }, [teachers]);
    const teacherOptions = teachers.map((teacher) => ({ value: teacher.person_id, label: teacher.name }));
    const draftTeacher = teachers.find((teacher) => teacher.person_id === draft?.personId);

    const save = async () => {
        if (!draft) return;
        try {
            setSaving(true);
            setSaveError(null);
            await createTermExtension({
                schoolId: getOrgConfig().schoolId,
                ...termKey,
                dto: {
                    person_id: draft.personId,
                    course_ids: draft.courseIds,
                    closing_time: fromDateTimeInput(draft.closingTime),
                    reason: draft.reason.trim(),
                },
            });
            setDraft(null);
            await load();
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "No se pudo guardar la extensión"));
        } finally {
            setSaving(false);
        }
    };

    const revoke = async () => {
        if (!revoking) return;
        try {
            await revokeTermExtension({ schoolId: getOrgConfig().schoolId, extensionId: revoking.extension_id });
            setRevoking(null);
            await load();
        } catch (err) {
            setRevoking(null);
            setError(getApiErrorMessage(err, "No se pudo revocar la extensión"));
        }
    };

    const toggleCourse = (courseId: string) =>
        setDraft((prev) =>
            prev
                ? {
                      ...prev,
                      courseIds: prev.courseIds.includes(courseId)
                          ? prev.courseIds.filter((id) => id !== courseId)
                          : [...prev.courseIds, courseId],
                  }
                : prev,
        );
    const draftClosing = draft ? fromDateTimeInput(draft.closingTime) : "";
    // what's still missing to save it (said under the form)
    const missing = draft
        ? [
              !draft.personId && "elige un profesor",
              !draft.closingTime
                  ? "indica hasta cuándo"
                  : draftClosing <= closingTime &&
                    `la fecha debe ser posterior al cierre del periodo (${formatDateTime(closingTime)})`,
              draft.reason.trim().length < 3 && "escribe el motivo",
          ].filter((item): item is string => !!item)
        : [];
    const canSave = !!draft && missing.length === 0;

    return (
        <FormSection title="Extensiones de captura">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-base-content/70 text-sm">
                    Amplía la captura de este periodo solo para algunos profesores. Las fechas del periodo limitan solo
                    la captura de profesores; la captura administrativa no se limita.
                </p>
                <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={!closingTime}
                    onClick={() => {
                        setSaveError(null);
                        setDraft(emptyDraft(closingTime));
                    }}>
                    <span className="iconify lucide--plus size-4"></span>
                    Agregar extensión
                </button>
            </div>
            <ErrorAlert message={error} />
            <div className="border-base-300 rounded-box mt-3 overflow-x-auto border">
                <table className="table-sm table">
                    <thead className="bg-base-200">
                        <tr>
                            <th>Profesor</th>
                            <th>Materias</th>
                            <th>Captura hasta</th>
                            <th>Motivo</th>
                            <th>Otorgada</th>
                            <th>Estado</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        {extensions.length === 0 ? (
                            <tr>
                                <td colSpan={7} className="text-base-content/60 py-4 text-center">
                                    Sin extensiones.
                                </td>
                            </tr>
                        ) : (
                            extensions.map((extension) => (
                                <tr key={extension.extension_id} className={extension.revoked ? "opacity-60" : ""}>
                                    <td>{extension.person_name || extension.person_id}</td>
                                    <td className="text-sm">
                                        {extension.course_ids.length === 0
                                            ? "Todas sus materias"
                                            : extension.course_ids.map((id) => courseNames[id] ?? id).join(", ")}
                                    </td>
                                    <td className="text-sm whitespace-nowrap">
                                        {formatDateTime(extension.closing_time)}
                                    </td>
                                    <td className="text-sm">{extension.reason}</td>
                                    <td className="text-xs whitespace-nowrap">
                                        {new Date(extension.created).toLocaleString()}
                                        {extension.created_by ? ` · ${extension.created_by}` : ""}
                                    </td>
                                    <td className="text-xs">
                                        {extension.revoked ? (
                                            <span>
                                                <span className="badge badge-ghost badge-sm">Revocada</span>{" "}
                                                {new Date(extension.revoked).toLocaleString()}
                                                {extension.revoked_by ? ` · ${extension.revoked_by}` : ""}
                                            </span>
                                        ) : (
                                            <span className="badge badge-success badge-sm">Vigente</span>
                                        )}
                                    </td>
                                    <td className="text-right">
                                        {!extension.revoked && (
                                            <button
                                                type="button"
                                                className="btn btn-ghost btn-xs"
                                                onClick={() => setRevoking(extension)}>
                                                Revocar
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {draft && (
                <dialog className="modal modal-open">
                    <div className="modal-box max-w-2xl">
                        <h3 className="text-lg font-medium">Extender la captura</h3>
                        <p className="text-base-content/70 mt-1 text-sm">
                            El periodo cierra el {formatDateTime(closingTime)}; la extensión debe cerrar después.
                        </p>
                        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                            <SelectField
                                label="Profesor"
                                value={draft.personId}
                                options={teacherOptions}
                                onChange={(value) => setDraft({ ...draft, personId: value, courseIds: [] })}
                                placeholder="Selecciona un profesor"
                                hint={
                                    teacherOptions.length === 0
                                        ? "No hay profesores asignados a materias de este ciclo y nivel."
                                        : undefined
                                }
                            />
                            <TextField
                                label="Captura hasta"
                                type="datetime-local"
                                value={draft.closingTime}
                                onChange={(value) => setDraft({ ...draft, closingTime: value })}
                            />
                        </div>
                        {draftTeacher && (
                            <div className="mt-3">
                                <div className="label-text mb-1">Materias</div>
                                <p className="text-base-content/60 mb-2 text-xs">
                                    Sin seleccionar ninguna, aplica a todas sus materias del nivel.
                                </p>
                                <div className="grid max-h-48 grid-cols-1 gap-1 overflow-y-auto md:grid-cols-2">
                                    {draftTeacher.courses.map((course) => (
                                        <label
                                            key={course.course_id}
                                            className="label cursor-pointer justify-start gap-2 text-sm">
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-sm"
                                                checked={draft.courseIds.includes(course.course_id)}
                                                onChange={() => toggleCourse(course.course_id)}
                                            />
                                            {courseNames[course.course_id]}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                        <textarea
                            className="textarea textarea-bordered mt-3 w-full"
                            placeholder="Motivo"
                            value={draft.reason}
                            onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
                        />
                        {missing.length > 0 && (
                            <p className="text-base-content/60 mt-2 text-sm">Para guardar: {missing.join("; ")}.</p>
                        )}
                        <ErrorAlert message={saveError} />
                        <div className="modal-action">
                            <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={!canSave || saving}
                                onClick={save}>
                                {saving && <span className="loading loading-spinner loading-sm"></span>}
                                Guardar
                            </button>
                        </div>
                    </div>
                    <div className="modal-backdrop" onClick={() => setDraft(null)}></div>
                </dialog>
            )}

            <ConfirmModal
                isOpen={revoking !== null}
                title="Revocar la extensión"
                message={
                    revoking
                        ? `${revoking.person_name || revoking.person_id} ya no podrá capturar después del cierre del periodo.`
                        : ""
                }
                confirmLabel="Revocar"
                onClose={() => setRevoking(null)}
                onConfirm={revoke}
            />
        </FormSection>
    );
}
