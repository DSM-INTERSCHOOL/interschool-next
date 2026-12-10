"use client";

import { useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { countCourseGrades } from "@/services/enrollment.service";

import { CampusField } from "../components/CampusField";
import { CourseDropModal, DroppedCourse } from "../components/CourseDropModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { GroupNarrowingFields } from "../components/GroupNarrowingFields";
import { groupCoursesPath } from "../groups/constants";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import {
    EMPTY_NARROWING,
    GroupNarrowing,
    NARROWING_DEPENDENTS,
    groupIdsByKey,
    useAcademicYearOptions,
    useCoreGroups,
    useGroupNarrowing,
} from "../hooks/useCoreGroups";
import { TeachersPanel } from "./components/TeachersPanel";
import { EnrollmentStatus, StudentRow, statusOf, useEnrollmentSheet } from "./hooks/useEnrollmentSheet";

type Tab = "students" | "teachers";

type View = "all" | EnrollmentStatus | "outside";

const ALL_COURSES = "__all__";

interface PendingUnenroll {
    personIds: string[];
    courseIds: string[];
    description: string;
    withGrades: DroppedCourse[]; // the student-course pairs with grades (deleted)
}

interface EnrollmentsPageProps {
    initial: { year?: string; stage?: string; group?: string };
}

const STATUS_BADGE: Record<EnrollmentStatus, string> = {
    complete: "badge-success",
    partial: "badge-warning",
    none: "badge-ghost",
};

// Enrollment of a group's students (core group enrollments) in the group's
// courses for an academic year (course-graph), and the courses' teachers.
export default function EnrollmentsPage({ initial }: EnrollmentsPageProps) {
    const campus = useCampusSelection();
    const { stages } = useAcademicOptions(campus.filter);
    const { years, defaultYear, error: yearsError } = useAcademicYearOptions({ keep: initial.year });
    const coreGroups = useCoreGroups();
    const [academicYearId, setAcademicYearId] = useState(initial.year ?? "");
    const [stageKey, setStageKey] = useState(initial.stage ?? "");
    const [narrowing, setNarrowing] = useState<GroupNarrowing>(EMPTY_NARROWING);
    const [groupKey, setGroupKey] = useState(initial.group ?? "");
    const [tab, setTab] = useState<Tab>("students");
    const [view, setView] = useState<View>("all");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [bulkCourse, setBulkCourse] = useState(ALL_COURSES);
    const [pendingUnenroll, setPendingUnenroll] = useState<PendingUnenroll | null>(null);
    const [checking, setChecking] = useState(false);
    const [checkError, setCheckError] = useState<string | null>(null);

    const { programs, modalities, programYears, fromCatalog, gradeAsk, groupOptions } = useGroupNarrowing(
        coreGroups,
        stageKey,
        narrowing,
        campus.filter,
    );

    // Default to the most recent academic year.
    useEffect(() => {
        if (!academicYearId && defaultYear) setAcademicYearId(defaultYear);
    }, [academicYearId, defaultYear]);

    const year = years.find((y) => y.value === academicYearId) ?? null;
    const groupIds = useMemo(() => groupIdsByKey(coreGroups.allGroups, groupKey), [coreGroups.allGroups, groupKey]);
    const { rows, courses, loading, error, busy, actionError, message, enroll, unenroll } = useEnrollmentSheet(
        year,
        groupKey,
        groupIds,
    );

    useEffect(() => {
        setSelected(new Set());
        setView("all");
        setBulkCourse(ALL_COURSES);
    }, [academicYearId, groupKey]);

    const changeStage = (value: string) => {
        setStageKey(value);
        setNarrowing(EMPTY_NARROWING);
        setGroupKey("");
    };

    const changeNarrowing = (field: keyof GroupNarrowing, value: string) => {
        setNarrowing((prev) => {
            const next = { ...prev, [field]: value };
            NARROWING_DEPENDENTS[field].forEach((dependent) => (next[dependent] = ""));
            return next;
        });
        setGroupKey("");
    };

    const courseCount = courses.length;
    const counts = useMemo(() => {
        const result: Record<View, number> = { all: rows.length, complete: 0, partial: 0, none: 0, outside: 0 };
        rows.forEach((row) => {
            if (!row.inGroup) result.outside++;
            else result[statusOf(row, courseCount)]++;
        });
        return result;
    }, [rows, courseCount]);

    const visibleRows = useMemo(
        () =>
            rows.filter((row) =>
                view === "all"
                    ? true
                    : view === "outside"
                      ? !row.inGroup
                      : row.inGroup && statusOf(row, courseCount) === view,
            ),
        [rows, view, courseCount],
    );

    const allCourseIds = courses.map((course) => course.course_id);
    const bulkCourseIds = bulkCourse === ALL_COURSES ? allCourseIds : [bulkCourse];
    const selectedIds = [...selected];
    const pendingInGroup = rows.filter((row) => row.inGroup && statusOf(row, courseCount) !== "complete");

    const toggleRow = (personId: string) =>
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(personId)) next.delete(personId);
            else next.add(personId);
            return next;
        });

    const allVisibleSelected = visibleRows.length > 0 && visibleRows.every((row) => selected.has(row.personId));
    const toggleAllVisible = () =>
        setSelected((prev) => {
            const next = new Set(prev);
            visibleRows.forEach((row) => (allVisibleSelected ? next.delete(row.personId) : next.add(row.personId)));
            return next;
        });

    const courseName = (courseId: string) => courses.find((course) => course.course_id === courseId)?.name ?? courseId;

    // Before unenrolling, the grades it would delete (asked as irreversible).
    const askUnenroll = async (target: Omit<PendingUnenroll, "withGrades">) => {
        setChecking(true);
        setCheckError(null);
        try {
            const counts = await countCourseGrades({
                schoolId: getOrgConfig().schoolId,
                personIds: target.personIds,
                courseIds: target.courseIds,
            });
            const names = new Map(rows.map((row) => [row.personId, row.name]));
            setPendingUnenroll({
                ...target,
                withGrades: counts.map((count) => ({
                    key: `${count.person_id}|${count.course_id}`,
                    name: `${names.get(count.person_id) ?? count.person_id} · ${courseName(count.course_id)}`,
                    grades: count.grades,
                })),
            });
        } catch (err) {
            setCheckError(getApiErrorMessage(err, "No se pudieron leer sus calificaciones"));
        } finally {
            setChecking(false);
        }
    };

    const toggleCell = (row: StudentRow, courseId: string) => {
        if (row.enrolled.has(courseId))
            askUnenroll({
                personIds: [row.personId],
                courseIds: [courseId],
                description: `a ${row.name} de ${courseName(courseId)}`,
            });
        else enroll([row.personId], [courseId]);
    };

    const ready = !!year && !!groupKey;
    const disabled = !!busy || loading || checking;

    return (
        <>
            <PageTitle title="Inscripción por grupo-materia" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <ErrorAlert message={yearsError ?? coreGroups.error} />
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
                                <SelectField
                                    label="Ciclo escolar"
                                    value={academicYearId}
                                    options={years}
                                    onChange={setAcademicYearId}
                                    placeholder="Selecciona un ciclo"
                                />
                                <CampusField campus={campus} onChange={() => changeStage("")} />
                                <SelectField
                                    label="Nivel"
                                    value={stageKey}
                                    options={stages}
                                    onChange={changeStage}
                                    placeholder="Selecciona un nivel"
                                />
                                <GroupNarrowingFields
                                    values={narrowing}
                                    programs={programs}
                                    modalities={modalities}
                                    programYears={programYears}
                                    onChange={changeNarrowing}
                                    fromCatalog={fromCatalog}
                                    gradeAsk={gradeAsk}
                                />
                                <SelectField
                                    label="Grupo"
                                    value={groupKey}
                                    options={groupOptions}
                                    onChange={setGroupKey}
                                    placeholder={stageKey ? "Selecciona un grupo" : "Elige primero el nivel"}
                                    disabled={!stageKey}
                                />
                            </div>
                            {ready && (
                                <Link
                                    href={groupCoursesPath(groupKey, academicYearId)}
                                    className="btn btn-ghost ml-auto">
                                    <span className="iconify lucide--arrow-left size-4"></span>
                                    Regresar
                                </Link>
                            )}
                        </div>
                    </div>
                </div>

                {ready && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <div className="mb-2 flex flex-wrap items-start justify-between gap-4">
                                <div>
                                    <h2 className="text-lg font-semibold">
                                        Grupo {groupKey} · Ciclo {academicYearId}
                                    </h2>
                                    <p className="text-base-content/70 text-sm">
                                        {counts.all - counts.outside} alumnos en el grupo · {courseCount} materias
                                    </p>
                                </div>
                                {tab === "students" && pendingInGroup.length > 0 && courseCount > 0 && (
                                    <button
                                        className="btn btn-primary"
                                        disabled={disabled}
                                        onClick={() =>
                                            enroll(
                                                pendingInGroup.map((row) => row.personId),
                                                allCourseIds,
                                            )
                                        }>
                                        <span className="iconify lucide--user-plus size-5"></span>
                                        Inscribir pendientes en todas las materias ({pendingInGroup.length})
                                    </button>
                                )}
                            </div>

                            <div role="tablist" className="tabs tabs-border mb-4">
                                <button
                                    role="tab"
                                    className={`tab gap-2 ${tab === "students" ? "tab-active" : ""}`}
                                    onClick={() => setTab("students")}>
                                    <span className="iconify lucide--users size-4"></span>
                                    Alumnos
                                </button>
                                <button
                                    role="tab"
                                    className={`tab gap-2 ${tab === "teachers" ? "tab-active" : ""}`}
                                    onClick={() => setTab("teachers")}>
                                    <span className="iconify lucide--presentation size-4"></span>
                                    Profesores
                                </button>
                            </div>

                            {tab === "teachers" ? (
                                <TeachersPanel academicYearId={academicYearId} groupKey={groupKey} />
                            ) : (
                                <>
                                    <ErrorAlert message={error} />
                                    <ErrorAlert message={actionError} />
                                    <ErrorAlert message={checkError} />
                                    {message && (
                                        <div className="alert alert-success mb-4">
                                            <span className="iconify lucide--check-circle size-6"></span>
                                            <div>{message}</div>
                                        </div>
                                    )}

                                    {loading && rows.length === 0 ? (
                                        <div className="flex justify-center py-16">
                                            <LoadingSpinner message="Cargando alumnos e inscripciones..." />
                                        </div>
                                    ) : courseCount === 0 ? (
                                        <p className="text-base-content/60 py-12 text-center">
                                            El grupo no tiene materias en el ciclo {academicYearId}.{" "}
                                            <Link href={groupCoursesPath(groupKey, academicYearId)} className="link">
                                                Agregar materias
                                            </Link>
                                        </p>
                                    ) : rows.length === 0 ? (
                                        <p className="text-base-content/60 py-12 text-center">
                                            El grupo no tiene alumnos en el ciclo {academicYearId}
                                        </p>
                                    ) : (
                                        <>
                                            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                                                <div role="tablist" className="tabs tabs-box tabs-sm">
                                                    {(
                                                        [
                                                            ["all", "Todos"],
                                                            ["none", "Sin inscribir"],
                                                            ["partial", "Parcial"],
                                                            ["complete", "Completos"],
                                                            ["outside", "Fuera del grupo"],
                                                        ] as [View, string][]
                                                    )
                                                        .filter(([key]) => key !== "outside" || counts.outside > 0)
                                                        .map(([key, label]) => (
                                                            <button
                                                                key={key}
                                                                role="tab"
                                                                className={`tab ${view === key ? "tab-active" : ""}`}
                                                                onClick={() => setView(key)}>
                                                                {label} ({counts[key]})
                                                            </button>
                                                        ))}
                                                </div>
                                                {selected.size > 0 && (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="text-sm">
                                                            {selected.size} {selected.size === 1 ? "alumno" : "alumnos"}
                                                        </span>
                                                        <select
                                                            className="select select-sm w-56"
                                                            value={bulkCourse}
                                                            onChange={(e) => setBulkCourse(e.target.value)}
                                                            aria-label="Materia de la acción">
                                                            <option value={ALL_COURSES}>Todas las materias</option>
                                                            {courses.map((course) => (
                                                                <option key={course.course_id} value={course.course_id}>
                                                                    {course.name}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <button
                                                            className="btn btn-primary btn-sm"
                                                            disabled={disabled}
                                                            onClick={() => enroll(selectedIds, bulkCourseIds)}>
                                                            Inscribir
                                                        </button>
                                                        <button
                                                            className="btn btn-error btn-outline btn-sm"
                                                            disabled={disabled}
                                                            onClick={() =>
                                                                askUnenroll({
                                                                    personIds: selectedIds,
                                                                    courseIds: bulkCourseIds,
                                                                    description: `a ${selectedIds.length} ${selectedIds.length === 1 ? "alumno" : "alumnos"} de ${
                                                                        bulkCourse === ALL_COURSES
                                                                            ? "todas las materias"
                                                                            : courseName(bulkCourse)
                                                                    }`,
                                                                })
                                                            }>
                                                            Dar de baja
                                                        </button>
                                                        <button
                                                            className="btn btn-ghost btn-sm"
                                                            onClick={() => setSelected(new Set())}>
                                                            Limpiar
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            {busy && (
                                                <div className="alert alert-info mb-3">
                                                    <span className="loading loading-spinner loading-sm"></span>
                                                    <div>{busy}</div>
                                                </div>
                                            )}

                                            <div className="overflow-x-auto">
                                                <table className="table-zebra table-sm table w-full">
                                                    <thead>
                                                        <tr>
                                                            <th className="w-8">
                                                                <input
                                                                    type="checkbox"
                                                                    className="checkbox checkbox-sm"
                                                                    checked={allVisibleSelected}
                                                                    onChange={toggleAllVisible}
                                                                    aria-label="Seleccionar todos"
                                                                />
                                                            </th>
                                                            <th>Folio</th>
                                                            <th>Alumno</th>
                                                            <th className="text-center">Materias</th>
                                                            {courses.map((course) => (
                                                                <th
                                                                    key={course.course_id}
                                                                    className="text-center font-mono text-xs"
                                                                    title={course.name}>
                                                                    {course.subject_id}
                                                                </th>
                                                            ))}
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {visibleRows.map((row) => {
                                                            const status = statusOf(row, courseCount);
                                                            return (
                                                                <tr key={row.personId}>
                                                                    <td>
                                                                        <input
                                                                            type="checkbox"
                                                                            className="checkbox checkbox-sm"
                                                                            checked={selected.has(row.personId)}
                                                                            onChange={() => toggleRow(row.personId)}
                                                                            aria-label={`Seleccionar a ${row.name}`}
                                                                        />
                                                                    </td>
                                                                    <td className="font-mono text-sm">
                                                                        {row.personId}
                                                                    </td>
                                                                    <td className="min-w-56">
                                                                        {row.name}
                                                                        {!row.inGroup && (
                                                                            <span
                                                                                className="badge badge-error badge-soft badge-sm ml-2"
                                                                                title="Tiene inscripciones en las materias del grupo, pero ya no está en el grupo del sistema central">
                                                                                Fuera del grupo
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                    <td className="text-center">
                                                                        <span
                                                                            className={`badge badge-sm ${STATUS_BADGE[status]}`}>
                                                                            {row.enrolled.size}/{courseCount}
                                                                        </span>
                                                                    </td>
                                                                    {courses.map((course) => {
                                                                        const enrolled = row.enrolled.has(
                                                                            course.course_id,
                                                                        );
                                                                        return (
                                                                            <td
                                                                                key={course.course_id}
                                                                                className="text-center">
                                                                                <button
                                                                                    className={`btn btn-xs btn-square ${enrolled ? "btn-success btn-soft" : "btn-ghost"}`}
                                                                                    disabled={disabled}
                                                                                    onClick={() =>
                                                                                        toggleCell(
                                                                                            row,
                                                                                            course.course_id,
                                                                                        )
                                                                                    }
                                                                                    title={`${course.name}: ${enrolled ? "inscrito (clic para dar de baja)" : "sin inscribir (clic para inscribir)"}`}
                                                                                    aria-label={`${row.name} en ${course.name}`}>
                                                                                    <span
                                                                                        className={`iconify size-4 ${enrolled ? "lucide--check" : "lucide--circle text-base-content/30"}`}></span>
                                                                                </button>
                                                                            </td>
                                                                        );
                                                                    })}
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                            <p className="text-base-content/50 mt-2 text-xs">
                                                Los alumnos salen del grupo del sistema central. Inscribir en una
                                                materia también inscribe en sus sub-cursos; dar de baja los quita de
                                                todos.
                                            </p>
                                        </>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <CourseDropModal
                isOpen={pendingUnenroll !== null}
                title="Dar de baja"
                intro={
                    <>
                        ¿Dar de baja {pendingUnenroll?.description}? También se da de baja de sus submaterias
                        {pendingUnenroll?.withGrades.length
                            ? "; se eliminan sus calificaciones en:"
                            : ". No tienen calificaciones en ellas."}
                    </>
                }
                courses={pendingUnenroll?.withGrades ?? []}
                confirmLabel="Dar de baja"
                saving={!!busy}
                onCancel={() => setPendingUnenroll(null)}
                onConfirm={async () => {
                    const target = pendingUnenroll;
                    setPendingUnenroll(null);
                    if (target) await unenroll(target.personIds, target.courseIds);
                    setSelected(new Set());
                }}
            />
        </>
    );
}
