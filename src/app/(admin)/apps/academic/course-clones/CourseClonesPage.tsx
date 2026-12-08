"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { PageTitle } from "@/components/PageTitle";
import { CourseCloneSummaryRow } from "@/interfaces/ICourseClone";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { cloneGroupCourses, getCloneSummary } from "@/services/courseClone.service";
import { useAuthStore } from "@/store/useAuthStore";

import { CampusField } from "../components/CampusField";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { GroupNarrowingFields } from "../components/GroupNarrowingFields";
import { groupCoursesPath } from "../groups/constants";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import {
    EMPTY_NARROWING,
    GroupNarrowing,
    NARROWING_DEPENDENTS,
    useAcademicYearOptions,
    useCoreGroups,
    useGroupNarrowing,
} from "../hooks/useCoreGroups";
import { cloneResultText } from "../lib/courseClone";

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface RowResult {
    ok: boolean;
    text: string;
}

// Copies the subjects of many groups from one academic year to another
// (each group to itself): the groups are narrowed by stage, program,
// modality, grade or key, and the ones to copy are checked.
export default function CourseClonesPage() {
    const personId = useAuthStore((state) => state.personId);
    const campus = useCampusSelection();
    const { stages } = useAcademicOptions(campus.filter);
    const coreGroups = useCoreGroups();
    const { years } = useAcademicYearOptions();
    const [stageKey, setStageKey] = useState("");
    const [narrowing, setNarrowing] = useState<GroupNarrowing>(EMPTY_NARROWING);
    const [search, setSearch] = useState("");
    const [sourceYear, setSourceYear] = useState("");
    const [targetYear, setTargetYear] = useState("");
    const [summary, setSummary] = useState<CourseCloneSummaryRow[]>([]);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [results, setResults] = useState<Map<string, RowResult>>(new Map());
    const [progress, setProgress] = useState<string | null>(null);
    const [confirming, setConfirming] = useState(false);

    const { programs, modalities, programYears, fromCatalog, gradeAsk, matchingGroups } = useGroupNarrowing(
        coreGroups,
        stageKey,
        narrowing,
        campus.filter,
    );

    // One row per group key (course-graph keys groups by it).
    const groups = useMemo(() => {
        const term = normalize(search.trim());
        const seen = new Set<string>();
        return matchingGroups
            .filter((group) => !term || normalize(`${group.academic_group_key} ${group.label ?? ""}`).includes(term))
            .filter((group) => !seen.has(group.academic_group_key) && !!seen.add(group.academic_group_key))
            .sort((a, b) => a.academic_group_key.localeCompare(b.academic_group_key, "es", { numeric: true }));
    }, [matchingGroups, search]);

    const loadSummary = useCallback(async () => {
        if (!sourceYear || !targetYear) return setSummary([]);
        try {
            setSummaryLoading(true);
            setError(null);
            setSummary(
                await getCloneSummary({ schoolId: getOrgConfig().schoolId, academicYearIds: [sourceYear, targetYear] }),
            );
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al consultar las materias de los grupos"));
        } finally {
            setSummaryLoading(false);
        }
    }, [sourceYear, targetYear]);

    useEffect(() => {
        setResults(new Map());
        loadSummary();
    }, [loadSummary]);

    const subjectsIn = useMemo(() => {
        const counts = new Map(summary.map((row) => [`${row.academic_year_id}|${row.group_id}`, row.roots]));
        return (year: string, groupKey: string) => counts.get(`${year}|${groupKey}`) ?? 0;
    }, [summary]);

    // Groups with subjects in the source year can be copied.
    const eligible = useMemo(
        () => (sourceYear ? groups.filter((group) => subjectsIn(sourceYear, group.academic_group_key) > 0) : []),
        [groups, sourceYear, subjectsIn],
    );
    const chosen = eligible.filter((group) => selected.has(group.academic_group_key));
    const allChosen = eligible.length > 0 && chosen.length === eligible.length;
    const sameYear = !!sourceYear && sourceYear === targetYear;
    const running = progress !== null;

    const toggle = (key: string) =>
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    const toggleAll = () =>
        setSelected((prev) => {
            const next = new Set(prev);
            eligible.forEach((group) =>
                allChosen ? next.delete(group.academic_group_key) : next.add(group.academic_group_key),
            );
            return next;
        });

    const changeStage = (value: string) => {
        setStageKey(value);
        setNarrowing(EMPTY_NARROWING);
    };
    const changeNarrowing = (field: keyof GroupNarrowing, value: string) =>
        setNarrowing((prev) => {
            const next = { ...prev, [field]: value };
            NARROWING_DEPENDENTS[field].forEach((dependent) => (next[dependent] = ""));
            return next;
        });

    const runClone = async () => {
        setConfirming(false);
        const { schoolId } = getOrgConfig();
        const next = new Map(results);
        for (const [i, group] of chosen.entries()) {
            const key = group.academic_group_key;
            setProgress(`Clonando ${i + 1} de ${chosen.length}: ${key}`);
            try {
                const result = await cloneGroupCourses({
                    schoolId,
                    dto: {
                        source_academic_year_id: sourceYear,
                        source_group_id: key,
                        target_academic_year_id: targetYear,
                        target_group_id: key,
                        created_by: personId ? String(personId) : null,
                    },
                });
                next.set(key, { ok: true, text: cloneResultText(result) });
            } catch (err) {
                next.set(key, { ok: false, text: getApiErrorMessage(err, "Error al clonar") });
            }
            setResults(new Map(next));
        }
        setProgress(null);
        setSelected(new Set());
        loadSummary();
    };

    const done = [...results.values()];
    const failed = done.filter((result) => !result.ok).length;

    return (
        <>
            <PageTitle title="Clonar materias de un ciclo a otro" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <p className="text-base-content/70 text-sm">
                            Copia las materias de cada grupo seleccionado (con sus sub-cursos, registros, agregaciones y
                            ponderaciones) del ciclo origen al ciclo destino, en el mismo grupo. No se copian alumnos,
                            profesores, calificaciones ni la configuración propia de cada materia. Las materias que ya
                            existen en el destino no se modifican.
                        </p>
                        <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-2">
                            <SelectField
                                label="Ciclo origen"
                                value={sourceYear}
                                options={years}
                                onChange={setSourceYear}
                                placeholder="Selecciona el ciclo origen"
                                disabled={running}
                            />
                            <SelectField
                                label="Ciclo destino"
                                value={targetYear}
                                options={years.filter((year) => year.value !== sourceYear)}
                                onChange={setTargetYear}
                                placeholder="Selecciona el ciclo destino"
                                disabled={running}
                            />
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
                            <CampusField campus={campus} onChange={() => changeStage("")} />
                            <SelectField
                                label="Nivel"
                                value={stageKey}
                                options={stages}
                                onChange={changeStage}
                                placeholder="Todos los niveles"
                                disabled={running}
                            />
                            {stageKey && (
                                <GroupNarrowingFields
                                    values={narrowing}
                                    programs={programs}
                                    modalities={modalities}
                                    programYears={programYears}
                                    onChange={changeNarrowing}
                                    fromCatalog={fromCatalog}
                                    gradeAsk={gradeAsk}
                                    minOptions={1}
                                />
                            )}
                            <div className="form-control">
                                <label className="label">
                                    <span className="label-text">Grupo</span>
                                </label>
                                <label className="input flex w-full items-center gap-2">
                                    <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                                    <input
                                        type="text"
                                        placeholder="Todos los grupos"
                                        className="grow"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        onKeyDown={(e) => e.key === "Escape" && setSearch("")}
                                    />
                                </label>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <ErrorAlert message={error ?? coreGroups.error} />
                        {sameYear && <ErrorAlert message="El ciclo origen y el destino deben ser distintos" />}
                        {progress && (
                            <div className="alert alert-info mb-2">
                                <span className="loading loading-spinner loading-sm"></span>
                                {progress}
                            </div>
                        )}
                        {!running && done.length > 0 && (
                            <div className={`alert mb-2 ${failed ? "alert-warning" : "alert-success"}`}>
                                <span className="iconify lucide--copy-check size-5"></span>
                                {done.length - failed}{" "}
                                {done.length - failed === 1 ? "grupo clonado" : "grupos clonados"}
                                {failed > 0 && `, ${failed} con error`}. El resultado de cada uno está en la tabla.
                            </div>
                        )}

                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-base-content/70 text-sm">
                                {coreGroups.loading
                                    ? "Cargando grupos…"
                                    : `${groups.length} ${groups.length === 1 ? "grupo" : "grupos"}` +
                                      (sourceYear && targetYear
                                          ? ` · ${eligible.length} con materias en ${sourceYear}`
                                          : "")}
                            </span>
                            <button
                                className="btn btn-primary"
                                disabled={!chosen.length || !targetYear || sameYear || running}
                                onClick={() => setConfirming(true)}>
                                <span className="iconify lucide--copy size-5"></span>
                                Clonar {chosen.length || ""} {chosen.length === 1 ? "grupo" : "grupos"}
                            </button>
                        </div>

                        {!sourceYear || !targetYear ? (
                            <p className="text-base-content/60 py-10 text-center text-sm">
                                Selecciona el ciclo origen y el ciclo destino.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="table-sm table w-full">
                                    <thead>
                                        <tr>
                                            <th className="w-10">
                                                <input
                                                    type="checkbox"
                                                    className="checkbox checkbox-primary checkbox-sm"
                                                    checked={allChosen}
                                                    disabled={!eligible.length || running}
                                                    onChange={toggleAll}
                                                    aria-label="Seleccionar todos"
                                                />
                                            </th>
                                            <th>Grupo</th>
                                            <th>Nivel</th>
                                            <th>Grado</th>
                                            <th className="text-center">Materias en {sourceYear}</th>
                                            <th className="text-center">Materias en {targetYear}</th>
                                            <th>Resultado</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {summaryLoading ? (
                                            <tr>
                                                <td colSpan={7} className="py-8 text-center">
                                                    <span className="loading loading-spinner loading-md"></span>
                                                </td>
                                            </tr>
                                        ) : groups.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="text-base-content/60 py-8 text-center">
                                                    Ningún grupo coincide con los filtros
                                                </td>
                                            </tr>
                                        ) : (
                                            groups.map((group) => {
                                                const key = group.academic_group_key;
                                                const inSource = subjectsIn(sourceYear, key);
                                                const inTarget = subjectsIn(targetYear, key);
                                                const result = results.get(key);
                                                return (
                                                    <tr key={key} className={inSource ? undefined : "opacity-50"}>
                                                        <td>
                                                            <input
                                                                type="checkbox"
                                                                className="checkbox checkbox-primary checkbox-sm"
                                                                checked={selected.has(key) && inSource > 0}
                                                                disabled={!inSource || running}
                                                                onChange={() => toggle(key)}
                                                                aria-label={`Clonar ${key}`}
                                                            />
                                                        </td>
                                                        <td className="whitespace-nowrap">
                                                            <Link
                                                                href={groupCoursesPath(key, sourceYear)}
                                                                className="link link-hover font-medium">
                                                                {key}
                                                            </Link>
                                                            {group.label && group.label !== key && (
                                                                <span className="text-base-content/60">
                                                                    {" "}
                                                                    · {group.label}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="whitespace-nowrap">
                                                            {group.academic_stage?.description ?? "—"}
                                                        </td>
                                                        <td className="whitespace-nowrap">
                                                            {group.program_year?.description ?? "—"}
                                                        </td>
                                                        <td className="text-center">{inSource || "—"}</td>
                                                        <td className="text-center">
                                                            {inTarget ? (
                                                                <span title="Las que ya existan se omiten">
                                                                    {inTarget}
                                                                </span>
                                                            ) : (
                                                                "—"
                                                            )}
                                                        </td>
                                                        <td className="text-sm">
                                                            {result ? (
                                                                <span
                                                                    className={
                                                                        result.ok ? "text-success" : "text-error"
                                                                    }>
                                                                    {result.text}
                                                                </span>
                                                            ) : !inSource ? (
                                                                <span className="text-base-content/50">
                                                                    Sin materias en {sourceYear}
                                                                </span>
                                                            ) : null}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <ConfirmModal
                isOpen={confirming}
                title="Clonar materias"
                message={
                    <>
                        Se copiarán las materias de {chosen.length} {chosen.length === 1 ? "grupo" : "grupos"} del ciclo{" "}
                        <b>{sourceYear}</b> al ciclo <b>{targetYear}</b>. Las que ya existan en el destino no se
                        modifican. ¿Continuar?
                    </>
                }
                confirmLabel="Clonar"
                onClose={() => setConfirming(false)}
                onConfirm={runClone}
            />
        </>
    );
}
