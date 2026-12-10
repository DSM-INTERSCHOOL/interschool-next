"use client";

import { useEffect, useMemo, useState } from "react";

import { CourseTreeNode } from "@/interfaces/ICourse";
import { GroupStudent } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGroupCourseTree } from "@/services/course.service";

import { CampusField } from "../../components/CampusField";
import { ErrorAlert, SelectField } from "../../components/FormFields";
import { GroupNarrowingFields } from "../../components/GroupNarrowingFields";
import { ChecklistItem, SearchField, SubjectChecklist, normalizeText } from "../../groups/components/SubjectChecklist";
import { useAcademicOptions } from "../../hooks/useAcademicOptions";
import { useCampusSelection } from "../../hooks/useCampuses";
import {
    EMPTY_NARROWING,
    GroupNarrowing,
    NARROWING_DEPENDENTS,
    useCoreGroups,
    useGroupNarrowing,
} from "../../hooks/useCoreGroups";

interface EnrollCoursesModalProps {
    academicYearId: string;
    studentName: string;
    placement: GroupStudent | null; // the student's group enrollment in the year (core)
    enrolledCourseIds: Set<string>;
    onClose: () => void;
    onEnroll: (courses: CourseTreeNode[]) => Promise<void>;
}

const countSubCourses = (course: CourseTreeNode): number =>
    (course.child_courses ?? []).reduce((total, child) => total + 1 + countSubCourses(child.child_course), 0);

const placementNarrowing = (placement: GroupStudent | null): GroupNarrowing =>
    placement
        ? {
              programId: placement.academic_program_id != null ? String(placement.academic_program_id) : "",
              modalityId: placement.academic_modality_id != null ? String(placement.academic_modality_id) : "",
              programYearKey: placement.program_year_key ?? "",
          }
        : EMPTY_NARROWING;

// Picks one or more courses of a group to enroll the student in. The filters
// start at the student's placement in the year (stage, program, modality,
// grade and group). Mount it only while open: it loads the groups.
export function EnrollCoursesModal({
    academicYearId,
    studentName,
    placement,
    enrolledCourseIds,
    onClose,
    onEnroll,
}: EnrollCoursesModalProps) {
    const campus = useCampusSelection();
    // The campus starts at the placement's: the stage and group it names are
    // among the options (unless the stage says the campus: nothing to set).
    const { setCampusId } = campus;
    const placementCampus = placement?.campus_id != null ? String(placement.campus_id) : "";
    useEffect(() => {
        if (placementCampus) setCampusId(placementCampus);
    }, [placementCampus, setCampusId]);
    const { stages } = useAcademicOptions(campus.filter);
    const coreGroups = useCoreGroups();
    const defaultGroupKey = placement?.academic_group_key ?? "";
    const [stageKey, setStageKey] = useState(placement?.academic_stage_key ?? "");
    const [narrowing, setNarrowing] = useState<GroupNarrowing>(() => placementNarrowing(placement));
    const [groupKey, setGroupKey] = useState(defaultGroupKey);
    const { programs, modalities, programYears, gradeAsk, groupOptions } = useGroupNarrowing(
        coreGroups,
        stageKey,
        narrowing,
        campus.filter,
        (taken) => setNarrowing((prev) => ({ ...prev, ...taken })),
    );
    const [courses, setCourses] = useState<CourseTreeNode[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!groupKey) {
            setCourses([]);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setError(null);
        getGroupCourseTree({ schoolId: getOrgConfig().schoolId, academicYearId, groupId: groupKey })
            .then(
                (tree) =>
                    !cancelled &&
                    setCourses(
                        tree.sort(
                            (a, b) => (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name, "es"),
                        ),
                    ),
            )
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar los cursos del grupo")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [academicYearId, groupKey]);

    const changeGroup = (value: string) => {
        setGroupKey(value);
        setSelected(new Set());
    };

    const changeStage = (value: string) => {
        setStageKey(value);
        setNarrowing(EMPTY_NARROWING);
        changeGroup("");
    };

    const changeNarrowing = (field: keyof GroupNarrowing, value: string) => {
        setNarrowing((prev) => {
            const next = { ...prev, [field]: value };
            NARROWING_DEPENDENTS[field].forEach((dependent) => (next[dependent] = ""));
            return next;
        });
        changeGroup("");
    };

    const resetToPlacement = () => {
        if (placementCampus) setCampusId(placementCampus);
        setStageKey(placement?.academic_stage_key ?? "");
        setNarrowing(placementNarrowing(placement));
        changeGroup(defaultGroupKey);
    };
    const atPlacement =
        !!placement && groupKey === defaultGroupKey && stageKey === (placement.academic_stage_key ?? "");

    const items = useMemo<ChecklistItem[]>(() => {
        const term = normalizeText(search.trim());
        return courses
            .filter((course) => !term || normalizeText(`${course.name} ${course.subject_id}`).includes(term))
            .map((course) => {
                const subCourses = countSubCourses(course);
                return {
                    id: course.course_id,
                    name: course.name,
                    code: course.subject_id,
                    addedNote: enrolledCourseIds.has(course.course_id) ? "ya inscrito" : undefined,
                    cells: [
                        <span key="group" className="badge badge-ghost badge-sm">
                            {course.group_id}
                        </span>,
                        <span key="sub" className="text-base-content/70 text-sm">
                            {subCourses > 0 ? subCourses : "—"}
                        </span>,
                    ],
                };
            });
    }, [courses, search, enrolledCourseIds]);

    const handleEnroll = async () => {
        const toEnroll = courses.filter((course) => selected.has(course.course_id));
        if (toEnroll.length === 0) return;
        setSaving(true);
        await onEnroll(toEnroll);
        setSaving(false);
    };

    return (
        <div className="modal modal-open">
            <div className="modal-box flex max-h-[90vh] max-w-3xl flex-col">
                <h3 className="text-lg font-bold">Inscribir en cursos</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    {studentName} · Ciclo {academicYearId}
                    {placement && (
                        <>
                            {" · "}
                            {atPlacement ? (
                                "filtros con su inscripción en el ciclo"
                            ) : (
                                <button className="link link-primary" onClick={resetToPlacement} disabled={saving}>
                                    volver a su grupo ({defaultGroupKey})
                                </button>
                            )}
                        </>
                    )}
                </p>

                <div className="mt-4">
                    <ErrorAlert message={error ?? coreGroups.error} />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <CampusField campus={campus} onChange={() => changeStage("")} />
                    <SelectField
                        label="Nivel"
                        value={stageKey}
                        options={stages}
                        onChange={changeStage}
                        placeholder="Todos los niveles"
                        disabled={saving}
                    />
                    <GroupNarrowingFields
                        values={narrowing}
                        programs={programs}
                        modalities={modalities}
                        programYears={programYears}
                        onChange={changeNarrowing}
                        gradeAsk={gradeAsk}
                    />
                    <SelectField
                        label="Grupo"
                        value={groupKey}
                        options={groupOptions}
                        onChange={changeGroup}
                        placeholder={coreGroups.loading ? "Cargando grupos..." : "Selecciona un grupo"}
                        disabled={saving || coreGroups.loading}
                        hint={groupKey && groupKey === defaultGroupKey ? "El grupo del alumno en el ciclo." : undefined}
                    />
                    <SearchField value={search} onChange={setSearch} />
                </div>

                <div className="mt-4 flex min-h-0 flex-1 flex-col">
                    <SubjectChecklist
                        columns={["Grupo", "Submaterias"]}
                        items={items}
                        selected={selected}
                        onChange={setSelected}
                        loading={loading}
                        disabled={saving}
                        emptyText={
                            !groupKey
                                ? "Selecciona un grupo"
                                : courses.length === 0
                                  ? "El grupo no tiene cursos en el ciclo"
                                  : "No hay cursos que coincidan"
                        }
                    />
                </div>
                <p className="text-base-content/60 mt-1 text-xs">
                    Al inscribir en un curso también se inscribe en sus submaterias.
                </p>

                <div className="modal-action mt-4 items-center">
                    <span className="text-base-content/70 mr-auto text-sm">
                        {selected.size} seleccionado{selected.size === 1 ? "" : "s"}
                    </span>
                    <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
                        Cancelar
                    </button>
                    <button className="btn btn-primary" onClick={handleEnroll} disabled={saving || selected.size === 0}>
                        {saving ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : (
                            `Inscribir (${selected.size})`
                        )}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onClose()}></div>
        </div>
    );
}
