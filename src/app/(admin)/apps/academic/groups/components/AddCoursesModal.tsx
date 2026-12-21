"use client";

import { useEffect, useMemo, useState } from "react";

import { IAcademicGroup } from "@/interfaces/IAcademicGroup";
import { CourseCreate, CourseTreeNode } from "@/interfaces/ICourse";
import { CurriculumRead } from "@/interfaces/ICurriculum";
import { CurriculumSubjectRead } from "@/interfaces/ICurriculumSubject";
import { SubjectRead } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { associateChildCourse, createCourse } from "@/services/course.service";
import { getAllCurriculumSubjects } from "@/services/curriculumSubject.service";

import { CheckboxField, SelectField } from "../../components/FormFields";
import { associationTypeFor } from "../../curriculums/constants";
import { courseCurriculumId } from "../../lib/curriculumKey";
import { defaultAttributes, fromRelation, toRelationPayload, validateAttributes } from "../../lib/relationAttributes";
import { SUBJECT_TYPE_OPTIONS, subjectTypeLabel } from "../../subjects/constants";
import { resolveGroupCurriculum } from "../hooks/useGroupCurriculum";
import { ChecklistItem, ErrorList, SearchField, SubjectChecklist, normalizeText } from "./SubjectChecklist";

interface AddCoursesModalProps {
    isOpen: boolean;
    group: IAcademicGroup;
    academicYearId: string;
    roots: CourseTreeNode[];
    subjects: SubjectRead[]; // stage catalog, for the subject type
    curriculums: CurriculumRead[];
    catalogLoading: boolean;
    programKeys: Map<number, string>;
    modalityKeys: Map<number, string>;
    onClose: () => void;
    // Called after adding; `close` is false when some subjects failed, so the
    // modal stays open with the errors while the page reloads.
    onAdded: (message: string, close: boolean) => void;
}

const children = (node: CurriculumSubjectRead) =>
    (node.child_curriculum_subjects ?? []).map((child) => child.child_curriculum_subject);

const countDescendants = (node: CurriculumSubjectRead): number =>
    children(node).reduce((total, child) => total + 1 + countDescendants(child), 0);

// Ids of the courses and all their sub-courses.
export const allCourseIds = (courses: CourseTreeNode[]): string[] =>
    courses.flatMap((course) => [
        course.course_id,
        ...allCourseIds((course.child_courses ?? []).map((c) => c.child_course)),
    ]);

const gradeLabel = (grade: string) => (grade === "0PF" ? "Preprimaria" : `Grado ${grade}`);

const ROOT_TYPE = "MATERIA"; // default type filter of the catalog list

// Adds several subjects to the group at once, from its curriculum by default:
// only the curriculum's root subjects are listed; each one is created as a
// root course and its sub-subjects as sub-courses, linked with the same
// relationship (aggregation of grades) the curriculum defines. Without a
// curriculum, or when it has no subjects, the stage's subject catalog is
// listed instead ("Mostrar todo el catálogo" adds it below the curriculum);
// those subjects become root courses outside the curriculum.
export function AddCoursesModal({
    isOpen,
    group,
    academicYearId,
    roots,
    subjects,
    curriculums,
    catalogLoading,
    programKeys,
    modalityKeys,
    onClose,
    onAdded,
}: AddCoursesModalProps) {
    const [curriculumId, setCurriculumId] = useState("");
    const [tree, setTree] = useState<CurriculumSubjectRead[]>([]);
    const [treeLoading, setTreeLoading] = useState(false);
    const [grade, setGrade] = useState("");
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [showAll, setShowAll] = useState(false);
    const [subjectType, setSubjectType] = useState(ROOT_TYPE);
    const [saving, setSaving] = useState(false);
    const [progress, setProgress] = useState<string | null>(null);
    const [errors, setErrors] = useState<string[]>([]);

    const groupGrade = group.program_year?.program_year_key ?? "";

    // The group's curriculum: the one of its courses, else the active one of
    // its stage, program and modality; none means the subject catalog.
    const groupCurriculumId = useMemo(
        () => resolveGroupCurriculum({ group, roots, curriculums, programKeys, modalityKeys })?.curriculum_id ?? "",
        [group, roots, curriculums, programKeys, modalityKeys],
    );

    useEffect(() => {
        if (!isOpen) return;
        setCurriculumId(groupCurriculumId);
        setSelected(new Set());
        setSearch("");
        setShowAll(false);
        setErrors([]);
        setProgress(null);
    }, [isOpen, groupCurriculumId]);

    // The catalog list starts at its root subjects (MATERIA), when it has any.
    useEffect(() => {
        if (!isOpen || catalogLoading) return;
        setSubjectType(subjects.some((subject) => subject.subject_type === ROOT_TYPE) ? ROOT_TYPE : "");
    }, [isOpen, catalogLoading, subjects]);

    useEffect(() => {
        setTree([]);
        if (!isOpen || !curriculumId) return;
        let cancelled = false;
        setTreeLoading(true);
        setSelected(new Set());
        getAllCurriculumSubjects({ schoolId: getOrgConfig().schoolId, curriculumId })
            .then((nodes) => {
                if (cancelled) return;
                // The API lists every node with its children nested; roots are
                // the ones that aren't anybody's child.
                const childIds = new Set(nodes.flatMap((node) => children(node).map((child) => child.subject_id)));
                setTree(nodes.filter((node) => !childIds.has(node.subject_id)));
            })
            .catch((err) => !cancelled && setErrors([getApiErrorMessage(err, "Error al cargar el plan de estudios")]))
            .finally(() => !cancelled && setTreeLoading(false));
        return () => {
            cancelled = true;
        };
    }, [isOpen, curriculumId]);

    const gradeOptions = useMemo(() => {
        const grades = [...new Set(tree.map((node) => node.program_year_id).filter(Boolean))];
        return grades
            .sort((a, b) => a.localeCompare(b, "es", { numeric: true }))
            .map((value) => ({ value, label: gradeLabel(value) }));
    }, [tree]);

    // Default to the group's grade when the curriculum has it.
    useEffect(() => {
        setGrade(gradeOptions.some((option) => option.value === groupGrade) ? groupGrade : "");
    }, [gradeOptions, groupGrade]);

    const existingIds = useMemo(() => new Set(allCourseIds(roots)), [roots]);
    const courseIdFor = (subjectId: string) =>
        `${getOrgConfig().schoolId}-${academicYearId}-${group.academic_group_key}-${subjectId}`;

    const visible = useMemo(() => {
        const term = normalizeText(search.trim());
        return tree
            .filter((node) => !grade || node.program_year_id === grade)
            .filter((node) => !term || normalizeText(`${node.subject_name} ${node.subject_id}`).includes(term))
            .sort(
                (a, b) =>
                    a.program_year_id.localeCompare(b.program_year_id, "es", { numeric: true }) ||
                    (a.sequence ?? 0) - (b.sequence ?? 0) ||
                    a.subject_name.localeCompare(b.subject_name, "es"),
            );
    }, [tree, grade, search]);

    const isAdded = (subjectId: string) => existingIds.has(courseIdFor(subjectId));

    // Plan mode: the curriculum has subjects. Otherwise the catalog is listed.
    const curriculum = curriculums.find((option) => option.curriculum_id === curriculumId);
    const planLoaded = !!curriculumId && !treeLoading;
    const usingPlan = planLoaded && tree.length > 0;
    const showCatalog = !treeLoading && (!usingPlan || showAll);

    // Every subject of the curriculum (any level), to leave out of the catalog.
    const planIds = useMemo(() => {
        const ids = new Set<string>();
        const walk = (node: CurriculumSubjectRead) => {
            ids.add(node.subject_id);
            children(node).forEach(walk);
        };
        tree.forEach(walk);
        return ids;
    }, [tree]);

    const catalogVisible = useMemo(() => {
        const term = normalizeText(search.trim());
        return subjects
            .filter((subject) => !planIds.has(subject.subject_id))
            .filter((subject) => !subjectType || subject.subject_type === subjectType)
            .filter(
                (subject) => !term || normalizeText(`${subject.subject_name} ${subject.subject_id}`).includes(term),
            );
    }, [subjects, planIds, subjectType, search]);

    const typeOptions = useMemo(() => {
        const types = new Set(
            subjects.filter((subject) => !planIds.has(subject.subject_id)).map((s) => s.subject_type),
        );
        return SUBJECT_TYPE_OPTIONS.filter((option) => types.has(option.value));
    }, [subjects, planIds]);

    const originCell = (inPlan: boolean) => (
        <span key="origin" className={`badge badge-sm ${inPlan ? "badge-primary badge-soft" : "badge-ghost"}`}>
            {inPlan ? "En el plan" : "Fuera del plan"}
        </span>
    );

    const planItems: ChecklistItem[] = (usingPlan ? visible : []).map((node) => {
        const descendants = countDescendants(node);
        return {
            id: node.subject_id,
            name: node.subject_name.trim(),
            code: node.subject_id,
            addedNote: isAdded(node.subject_id) ? "ya está en el grupo" : undefined,
            cells: [
                <span
                    key="grade"
                    className={`badge badge-sm ${node.program_year_id === groupGrade ? "badge-primary badge-soft" : "badge-ghost"}`}>
                    {gradeLabel(node.program_year_id)}
                </span>,
                <span key="children" className="text-base-content/70 text-sm">
                    {descendants > 0 ? descendants : "—"}
                </span>,
                ...(showAll ? [originCell(true)] : []),
            ],
        };
    });

    const catalogItems: ChecklistItem[] = (showCatalog ? catalogVisible : []).map((subject) => ({
        id: subject.subject_id,
        name: subject.subject_name.trim(),
        code: subject.subject_id,
        addedNote: isAdded(subject.subject_id) ? "ya está en el grupo" : undefined,
        cells: usingPlan
            ? [
                  <span key="grade" className="text-base-content/50 text-sm">
                      {subjectTypeLabel(subject.subject_type)}
                  </span>,
                  <span key="children" className="text-base-content/70 text-sm">
                      —
                  </span>,
                  originCell(false),
              ]
            : [
                  <span key="type" className="text-base-content/70 text-sm">
                      {subjectTypeLabel(subject.subject_type)}
                  </span>,
              ],
    }));

    const items = [...planItems, ...catalogItems];
    const columns = usingPlan ? ["Grado", "Submaterias", ...(showAll ? ["Origen"] : [])] : ["Tipo"];

    const buildDto = (node: CurriculumSubjectRead, isRoot: boolean, position: number | null): CourseCreate => {
        const { schoolId } = getOrgConfig();
        const subject = subjects.find((s) => s.subject_id === node.subject_id);
        const programYear = group.program_year;
        return {
            school_id: String(schoolId),
            name: node.subject_name.trim(),
            group_id: group.academic_group_key,
            subject_id: node.subject_id,
            subject_type: subject?.subject_type ?? node.curriculum_subject_type,
            academic_year_id: academicYearId,
            academic_stage_id: group.academic_stage.academic_stage_key,
            type: "COURSE",
            is_root: isRoot,
            divisible: false,
            label_group_id: group.academic_group_key,
            academic_program_id: programKeys.get(programYear?.academic_program_id) ?? null,
            academic_modality_id:
                programYear?.academic_modality_id != null
                    ? (modalityKeys.get(programYear.academic_modality_id) ?? null)
                    : null,
            program_year_id: programYear?.program_year_key ?? null,
            academy_id: node.academy_id ?? subject?.academy_id ?? null,
            department_id: node.department_id ?? subject?.department_id ?? null,
            category_id: node.category_id ?? subject?.category_id ?? null,
            faculty_id: node.faculty_id ?? subject?.faculty_id ?? null,
            position,
            curriculum_id: courseCurriculumId(curriculumId),
        };
    };

    // A catalog subject: a root course outside the curriculum, no sub-courses.
    const buildCatalogDto = (subject: SubjectRead, position: number): CourseCreate => {
        const { schoolId } = getOrgConfig();
        const programYear = group.program_year;
        return {
            school_id: String(schoolId),
            name: subject.subject_name.trim(),
            group_id: group.academic_group_key,
            subject_id: subject.subject_id,
            subject_type: subject.subject_type,
            academic_year_id: academicYearId,
            academic_stage_id: group.academic_stage.academic_stage_key,
            type: "COURSE",
            is_root: true,
            divisible: false,
            label_group_id: group.academic_group_key,
            academic_program_id: programKeys.get(programYear?.academic_program_id) ?? null,
            academic_modality_id:
                programYear?.academic_modality_id != null
                    ? (modalityKeys.get(programYear.academic_modality_id) ?? null)
                    : null,
            program_year_id: programYear?.program_year_key ?? null,
            academy_id: subject.academy_id ?? null,
            department_id: subject.department_id ?? null,
            category_id: subject.category_id ?? null,
            faculty_id: subject.faculty_id ?? null,
            position,
            curriculum_id: null,
        };
    };

    // Creates the sub-courses of a course, following the curriculum tree.
    // Sub-courses take their parent's position, like the existing data.
    const addChildren = async (node: CurriculumSubjectRead, parentId: string, position: number | null) => {
        const { schoolId } = getOrgConfig();
        for (const relation of node.child_curriculum_subjects ?? []) {
            const child = relation.child_curriculum_subject;
            const childId = courseIdFor(child.subject_id);
            if (!existingIds.has(childId)) await createCourse({ schoolId, dto: buildDto(child, false, position) });
            const attributes = fromRelation(relation.relationship_data);
            const payload = toRelationPayload(
                associationTypeFor(child.curriculum_subject_type),
                validateAttributes(attributes) ? defaultAttributes() : attributes,
            );
            await associateChildCourse({ schoolId, parentCourseId: parentId, childCourseId: childId, payload });
            await addChildren(child, childId, position);
        }
    };

    const handleAdd = async () => {
        const { schoolId } = getOrgConfig();
        // Curriculum subjects first (by grade and sequence), then the catalog's.
        const fromPlan = (usingPlan ? tree : [])
            .filter((node) => selected.has(node.subject_id) && !isAdded(node.subject_id))
            .sort(
                (a, b) =>
                    a.program_year_id.localeCompare(b.program_year_id, "es", { numeric: true }) ||
                    (a.sequence ?? 0) - (b.sequence ?? 0),
            );
        const fromCatalog = (showCatalog ? subjects : []).filter(
            (subject) =>
                selected.has(subject.subject_id) && !planIds.has(subject.subject_id) && !isAdded(subject.subject_id),
        );
        const toAdd = [
            ...fromPlan.map((node) => ({ name: node.subject_name.trim(), id: node.subject_id, node })),
            ...fromCatalog.map((subject) => ({ name: subject.subject_name.trim(), id: subject.subject_id, subject })),
        ];
        if (toAdd.length === 0) return;
        setSaving(true);
        setErrors([]);
        const failed: string[] = [];
        let position = Math.max(0, ...roots.map((root) => root.position ?? 0));
        let added = 0;
        for (const [i, entry] of toAdd.entries()) {
            setProgress(`Agregando ${i + 1} de ${toAdd.length}: ${entry.name}`);
            position += 1;
            try {
                if ("node" in entry) {
                    await createCourse({ schoolId, dto: buildDto(entry.node, true, position) });
                    await addChildren(entry.node, courseIdFor(entry.id), position);
                } else {
                    await createCourse({ schoolId, dto: buildCatalogDto(entry.subject, position) });
                }
                added++;
            } catch (err) {
                failed.push(`${entry.name} (${entry.id}): ${getApiErrorMessage(err, "error")}`);
            }
        }
        setSaving(false);
        setProgress(null);
        const message = added === 1 ? "Se agregó 1 materia al grupo" : `Se agregaron ${added} materias al grupo`;
        if (failed.length > 0) {
            setErrors([added ? `${message}, pero hubo errores:` : "No se pudo agregar:", ...failed]);
            setSelected(new Set());
        }
        onAdded(message, failed.length === 0);
    };

    if (!isOpen) return null;

    const curriculumOptions = curriculums.map((curriculum) => ({
        value: curriculum.curriculum_id,
        label: `${curriculum.curriculum_id} — ${curriculum.curriculum_name}`,
    }));
    // What "Agregar" adds: selected subjects of the list being used, even if
    // a filter hides them now.
    const selectedCount = [...selected].filter(
        (id) =>
            !isAdded(id) &&
            ((usingPlan && tree.some((node) => node.subject_id === id)) ||
                (showCatalog && !planIds.has(id) && subjects.some((subject) => subject.subject_id === id))),
    ).length;
    const showTypeFilter = showCatalog && typeOptions.length > 0;
    const notice = treeLoading
        ? null
        : !curriculumId
          ? curriculums.length === 0
              ? "El nivel no tiene plan de estudios: se muestra el catálogo de materias."
              : "Sin plan de estudios: se muestra el catálogo de materias."
          : !usingPlan
            ? `El plan «${curriculum?.curriculum_name ?? curriculumId}» no tiene materias: se muestra el catálogo de materias.`
            : null;

    return (
        <div className="modal modal-open">
            <div className="modal-box flex max-h-[90vh] max-w-3xl flex-col">
                <h3 className="text-lg font-bold">Agregar materias al grupo</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    Grupo {group.academic_group_key} · Ciclo {academicYearId}
                    {groupGrade && ` · ${gradeLabel(groupGrade)}`}
                </p>

                <ErrorList errors={errors} />

                <div
                    className={`mt-2 grid grid-cols-1 gap-4 ${usingPlan && showTypeFilter ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
                    <SelectField
                        label="Plan de estudios"
                        value={curriculumId}
                        options={curriculumOptions}
                        onChange={setCurriculumId}
                        placeholder={catalogLoading ? "Cargando planes..." : "Sin plan: catálogo de materias"}
                        disabled={saving}
                    />
                    {usingPlan && (
                        <SelectField
                            label="Grado"
                            value={grade}
                            options={gradeOptions}
                            onChange={setGrade}
                            placeholder="Todos los grados"
                            disabled={saving}
                        />
                    )}
                    {showTypeFilter && (
                        <SelectField
                            label={usingPlan ? "Tipo (catálogo)" : "Tipo"}
                            value={subjectType}
                            options={typeOptions}
                            onChange={setSubjectType}
                            placeholder="Todos los tipos"
                            disabled={saving}
                        />
                    )}
                    <SearchField value={search} onChange={setSearch} />
                </div>

                {notice && (
                    <div className="alert alert-info alert-soft mt-4 py-2 text-sm">
                        <span className="iconify lucide--info size-5"></span>
                        <span>{notice}</span>
                    </div>
                )}
                {usingPlan && (
                    <div className="mt-2">
                        <CheckboxField
                            label="Mostrar todo el catálogo"
                            checked={showAll}
                            onChange={setShowAll}
                            hint="Agrega debajo las materias del nivel que no están en el plan; se crean fuera del plan."
                            disabled={saving}
                        />
                    </div>
                )}

                <div className="mt-4 flex min-h-0 flex-1 flex-col">
                    <SubjectChecklist
                        columns={columns}
                        items={items}
                        selected={selected}
                        onChange={setSelected}
                        loading={treeLoading || catalogLoading}
                        disabled={saving}
                        emptyText={
                            usingPlan || subjects.length > 0
                                ? "No hay materias que coincidan"
                                : "El nivel no tiene materias en el catálogo: agrégalas en Materias."
                        }
                    />
                </div>

                <div className="modal-action mt-4 items-center">
                    <span className="text-base-content/70 mr-auto text-sm">
                        {progress ?? `${selectedCount} seleccionada${selectedCount === 1 ? "" : "s"}`}
                    </span>
                    <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
                        {errors.length ? "Cerrar" : "Cancelar"}
                    </button>
                    <button className="btn btn-primary" onClick={handleAdd} disabled={saving || selectedCount === 0}>
                        {saving ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : (
                            `Agregar (${selectedCount})`
                        )}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onClose()}></div>
        </div>
    );
}
