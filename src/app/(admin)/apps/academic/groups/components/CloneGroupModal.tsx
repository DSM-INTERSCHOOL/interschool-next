"use client";

import { useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { IAcademicGroup } from "@/interfaces/IAcademicGroup";
import { CourseCloneResult } from "@/interfaces/ICourseClone";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { cloneGroupCourses } from "@/services/courseClone.service";
import { useAuthStore } from "@/store/useAuthStore";

import { ErrorAlert, SelectField } from "../../components/FormFields";
import { SelectOption } from "../../hooks/useAcademicOptions";
import { groupLabel } from "../../hooks/useCoreGroups";
import { cloneResultText, groupCourseFields } from "../../lib/courseClone";
import { groupCoursesPath } from "../constants";

type CloneMode = "GROUP" | "YEAR";

interface CloneGroupModalProps {
    isOpen: boolean;
    group: IAcademicGroup;
    academicYearId: string;
    subjectCount: number;
    allGroups: IAcademicGroup[];
    years: SelectOption[];
    programKeys: Map<number, string>;
    modalityKeys: Map<number, string>;
    onClose: () => void;
}

const MODES: { mode: CloneMode; title: string; description: string; icon: string }[] = [
    {
        mode: "GROUP",
        title: "Hacia otro grupo",
        description: "Mismo ciclo: las materias de este grupo pasan a otro grupo del nivel.",
        icon: "lucide--users",
    },
    {
        mode: "YEAR",
        title: "Hacia otro ciclo",
        description: "Mismo grupo: las materias de este ciclo pasan a otro ciclo escolar.",
        icon: "lucide--calendar-range",
    },
];

// Copies the subjects of the group in the year (with their sub-courses,
// records and how they roll up) to another group of the year or to the group
// in another year. Students, teachers, grades and the subjects' own grade
// configs aren't copied; subjects already in the target are left as they are.
export function CloneGroupModal({
    isOpen,
    group,
    academicYearId,
    subjectCount,
    allGroups,
    years,
    programKeys,
    modalityKeys,
    onClose,
}: CloneGroupModalProps) {
    const personId = useAuthStore((state) => state.personId);
    const [mode, setMode] = useState<CloneMode>("GROUP");
    const [targetGroupId, setTargetGroupId] = useState("");
    const [targetYear, setTargetYear] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<CourseCloneResult | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setMode("GROUP");
        setTargetGroupId("");
        setTargetYear("");
        setError(null);
        setResult(null);
    }, [isOpen]);

    // Groups of the same stage, but this one (a key may repeat in the core).
    const groupOptions = useMemo(
        () =>
            allGroups
                .filter(
                    (other) =>
                        other.academic_group_key !== group.academic_group_key &&
                        other.academic_stage?.academic_stage_key === group.academic_stage?.academic_stage_key,
                )
                .sort((a, b) => a.academic_group_key.localeCompare(b.academic_group_key, "es", { numeric: true }))
                .map((other) => ({ value: String(other.id), label: groupLabel(other) })),
        [allGroups, group],
    );
    const yearOptions = useMemo(() => years.filter((year) => year.value !== academicYearId), [years, academicYearId]);
    const targetGroup = allGroups.find((other) => String(other.id) === targetGroupId);
    const differentGrade = mode === "GROUP" && targetGroup && targetGroup.program_year_id !== group.program_year_id;

    if (!isOpen) return null;

    const target =
        mode === "GROUP"
            ? targetGroup && { groupKey: targetGroup.academic_group_key, year: academicYearId }
            : targetYear && { groupKey: group.academic_group_key, year: targetYear };

    const handleClone = async () => {
        if (!target) return setError(mode === "GROUP" ? "Elige el grupo destino" : "Elige el ciclo destino");
        try {
            setSaving(true);
            setError(null);
            setResult(
                await cloneGroupCourses({
                    schoolId: getOrgConfig().schoolId,
                    dto: {
                        source_academic_year_id: academicYearId,
                        source_group_id: group.academic_group_key,
                        target_academic_year_id: target.year,
                        target_group_id: target.groupKey,
                        // Another group takes its own program, modality and grade.
                        ...(mode === "GROUP" ? groupCourseFields(targetGroup, programKeys, modalityKeys) : {}),
                        created_by: personId ? String(personId) : null,
                    },
                }),
            );
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al clonar las materias"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-2xl">
                <h3 className="text-lg font-bold">Clonar materias</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    Origen: grupo <b>{group.academic_group_key}</b>, ciclo <b>{academicYearId}</b> · {subjectCount}{" "}
                    {subjectCount === 1 ? "materia" : "materias"} con sus sub-cursos y registros.
                </p>

                <div className="mt-4">
                    <ErrorAlert message={error} />
                </div>

                {result ? (
                    <div className="space-y-3">
                        <div className={`alert ${result.created_subjects.length ? "alert-success" : "alert-warning"}`}>
                            <span className="iconify lucide--copy-check size-5"></span>
                            <div>
                                Grupo {result.target.group_id}, ciclo {result.target.academic_year_id}:{" "}
                                {cloneResultText(result)}.
                            </div>
                        </div>
                        {result.skipped.length > 0 && (
                            <div className="text-sm">
                                <p className="font-medium">Omitidas:</p>
                                <ul className="text-base-content/70 list-disc pl-5">
                                    {result.skipped.map((subject) => (
                                        <li key={subject.course_id}>
                                            {subject.name ?? subject.course_id}: {subject.reason}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        <div className="modal-action">
                            <Link
                                href={groupCoursesPath(result.target.group_id, result.target.academic_year_id)}
                                className="btn btn-outline"
                                onClick={onClose}>
                                Ver el grupo destino
                            </Link>
                            <button type="button" className="btn btn-primary" onClick={onClose}>
                                Cerrar
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {MODES.map((option) => (
                                <button
                                    key={option.mode}
                                    type="button"
                                    className={`rounded-box border p-3 text-left transition ${mode === option.mode ? "border-primary bg-primary/5" : "border-base-300 hover:border-base-content/30"}`}
                                    onClick={() => setMode(option.mode)}
                                    disabled={saving}>
                                    <div className="flex items-center gap-2 font-medium">
                                        <span className={`iconify ${option.icon} size-4`}></span>
                                        {option.title}
                                    </div>
                                    <p className="text-base-content/60 mt-1 text-xs">{option.description}</p>
                                </button>
                            ))}
                        </div>

                        <div className="mt-4">
                            {mode === "GROUP" ? (
                                <SelectField
                                    label="Grupo destino"
                                    value={targetGroupId}
                                    options={groupOptions}
                                    onChange={setTargetGroupId}
                                    placeholder="Selecciona un grupo"
                                    hint={`Ciclo ${academicYearId}. Toma el programa, la modalidad y el grado del grupo destino.`}
                                />
                            ) : (
                                <SelectField
                                    label="Ciclo destino"
                                    value={targetYear}
                                    options={yearOptions}
                                    onChange={setTargetYear}
                                    placeholder="Selecciona un ciclo"
                                    hint={`Grupo ${group.academic_group_key}.`}
                                />
                            )}
                            {differentGrade && (
                                <p className="text-warning mt-2 text-sm">
                                    El grupo destino es de otro grado ({targetGroup?.program_year?.description}): las
                                    materias se copian con el grado del grupo destino. Revisa que correspondan.
                                </p>
                            )}
                        </div>

                        <p className="text-base-content/60 mt-4 text-xs">
                            Se copian las materias con sus sub-cursos, registros, agregaciones y ponderaciones. No se
                            copian alumnos, profesores, calificaciones ni la configuración de calificaciones propia de
                            cada materia (en el destino empieza heredando). Las materias que ya existen en el destino no
                            se modifican.
                        </p>

                        <div className="modal-action">
                            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleClone}
                                disabled={saving || !target}>
                                {saving ? (
                                    <span className="loading loading-spinner loading-sm"></span>
                                ) : (
                                    <span className="iconify lucide--copy size-4"></span>
                                )}
                                Clonar
                            </button>
                        </div>
                    </>
                )}
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onClose()}></div>
        </div>
    );
}
