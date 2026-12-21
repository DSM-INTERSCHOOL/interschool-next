"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { CourseCreate, CourseTreeNode } from "@/interfaces/ICourse";
import { CurriculumSubjectRead, CurriculumSubjectRelationData } from "@/interfaces/ICurriculumSubject";
import { SubjectRead } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { associateChildCourse, createCourse, updateChildCourseRelation } from "@/services/course.service";
import { createSubject } from "@/services/subject.service";
import { useAuthStore } from "@/store/useAuthStore";

import { ErrorAlert, SelectField, TextField } from "../../components/FormFields";
import { RelationAttributesEditor } from "../../components/RelationAttributesEditor";
import { associationTypeFor } from "../../curriculums/constants";
import { courseCurriculumId } from "../../lib/curriculumKey";
import {
    AttributeState,
    AttributesState,
    attributeWeightTotals,
    defaultAttributes,
    fromRelation,
    siblingWeights,
    toRelationPayload,
    validateAttributes,
    validateWeightTotals,
    withAggregation,
} from "../../lib/relationAttributes";
import { SUBJECT_TYPE_OPTIONS, subjectTypeLabel } from "../../subjects/constants";
import { GroupCurriculum } from "../hooks";
import { ChecklistItem, ErrorList, SearchField, SubjectChecklist, normalizeText } from "./SubjectChecklist";

export type ChildCourseTarget =
    | { mode: "create"; parent: CourseTreeNode }
    | { mode: "edit"; parent: CourseTreeNode; child: CourseTreeNode; relation: CurriculumSubjectRelationData };

interface ChildCourseModalProps {
    target: ChildCourseTarget | null;
    subjects: SubjectRead[]; // catalog of the group's stage
    plan: GroupCurriculum; // the group's curriculum (none: it works from the catalog)
    stageKey: string | undefined; // the group's stage, for subjects created here
    onSubjectCreated: (subject: SubjectRead) => void;
    existingCourseIds: Set<string>; // every course of the group, sub-courses included
    catalogLoading: boolean;
    onClose: () => void;
    // `close` is false when some subjects failed, so the modal stays open.
    onSaved: (message: string | null, close: boolean) => void;
    // Only these subject types can be added (e.g. from the grade capture).
    allowedTypes?: string[];
}

// Sub-courses usually come from sub-subjects; start there when the stage has them.
const DEFAULT_SUBJECT_TYPE = "SUBMATERIA";
// Records aren't picked from the catalog: they're numbered copies of the
// parent's subject ("{parent course}-R{n}"), so only how many is asked.
const RECORD_TYPE = "REGISTRO";
const MAX_RECORDS = 50;
const recordSuffix = (n: number) => `-R${n}`;
// Aspects and skills: the list is the stage's ones in the subject catalog. One
// captured here belongs to the group only: just its course is created (no
// catalog subject, no curriculum), keyed like the records with a letter:
// "{parent course}-A{n}" (subject id "{parent subject}-A{n}"), "-H{n}" a skill.
interface GroupOnlyType {
    letter: string;
    one: string; // "aspecto"
    newLabel: string; // "Nuevo aspecto"
    many: string; // "aspectos"
    selected: string; // "seleccionado"
    ofThe: string; // "del aspecto"
}
const GROUP_ONLY_TYPES: Record<string, GroupOnlyType> = {
    ASPECTO: {
        letter: "A",
        one: "aspecto",
        newLabel: "Nuevo aspecto",
        many: "aspectos",
        selected: "seleccionado",
        ofThe: "del aspecto",
    },
    HABILIDAD: {
        letter: "H",
        one: "habilidad",
        newLabel: "Nueva habilidad",
        many: "habilidades",
        selected: "seleccionada",
        ofThe: "de la habilidad",
    },
};
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Adds sub-courses under one of the group's courses: pick the subject type,
// then one or more subjects of that type. The list is the parent's children
// in the group's curriculum; with no curriculum, or none of that type in it,
// the stage's subject catalog ("Mostrar todo el catálogo" adds the catalog to
// the curriculum's). Sub-courses from the curriculum point to it; the others
// are outside it. All of them get the same
// relationship (how their grades roll up into the parent). In edit mode it
// changes the relationship of an existing sub-course.
export function ChildCourseModal({
    target,
    subjects,
    plan,
    stageKey,
    onSubjectCreated,
    existingCourseIds,
    catalogLoading,
    onClose,
    onSaved,
    allowedTypes,
}: ChildCourseModalProps) {
    const [subjectType, setSubjectType] = useState("");
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [attributes, setAttributes] = useState<AttributesState>(defaultAttributes);
    const [saving, setSaving] = useState(false);
    const [progress, setProgress] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [failures, setFailures] = useState<string[]>([]);
    const [newSubject, setNewSubject] = useState({ id: "", name: "" });
    const [newAspectOpen, setNewAspectOpen] = useState(false);
    // Subjects captured here: created in the catalog only when "Agregar" is
    // pressed, so cancelling leaves nothing behind.
    const [pendingSubjects, setPendingSubjects] = useState<SubjectRead[]>([]);
    const [recordCount, setRecordCount] = useState("1");
    const [showAll, setShowAll] = useState(false);
    // Change how every child of the parent rolls up, not only this one's
    // weight (the siblings share it).
    const [changeAll, setChangeAll] = useState(false);
    const personId = useAuthStore((state) => state.personId);

    const parent = target?.parent;
    const courseIdFor = (subjectId: string) =>
        parent ? `${parent.school_id}-${parent.academic_year_id}-${parent.group_id}-${subjectId}` : subjectId;

    useEffect(() => {
        if (!target) return;
        setError(null);
        setFailures([]);
        setProgress(null);
        setChangeAll(false);
        if (target.mode === "edit") {
            setAttributes(fromRelation(target.relation));
        } else {
            // New children start with the same settings as their siblings.
            const sibling = target.parent.child_courses?.[0]?.relationship_data;
            setAttributes(sibling ? fromRelation(sibling) : defaultAttributes());
            setSelected(new Set());
            setSearch("");
            setNewSubject({ id: "", name: "" });
            setNewAspectOpen(false);
            setPendingSubjects([]);
            setRecordCount("1");
            setShowAll(false);
        }
    }, [target]);

    // The parent's children in the group's curriculum, as subjects (type from
    // the catalog when it has the subject), with their relationship there.
    const planChildren = useMemo(() => {
        if (target?.mode !== "create" || !plan.curriculum) return [];
        const node = plan.nodes.find((candidate) => candidate.subject_id === target.parent.subject_id);
        return (node?.child_curriculum_subjects ?? []).map(({ child_curriculum_subject: child, relationship_data }) => {
            const inCatalog = subjects.find((subject) => subject.subject_id === child.subject_id);
            return {
                node: child as CurriculumSubjectRead,
                relation: relationship_data,
                subject: {
                    subject_id: child.subject_id,
                    subject_name: child.subject_name.trim(),
                    subject_type: inCatalog?.subject_type || child.curriculum_subject_type,
                    academic_stage_id: inCatalog?.academic_stage_id ?? stageKey ?? "",
                    academy_id: child.academy_id ?? inCatalog?.academy_id,
                    department_id: child.department_id ?? inCatalog?.department_id,
                    category_id: child.category_id ?? inCatalog?.category_id,
                    faculty_id: child.faculty_id ?? inCatalog?.faculty_id,
                } as SubjectRead,
            };
        });
    }, [target, plan.curriculum, plan.nodes, subjects, stageKey]);
    const planIds = useMemo(() => new Set(planChildren.map((child) => child.subject.subject_id)), [planChildren]);

    // A parent without children takes its first curriculum child's
    // relationship (how grades roll up), when the curriculum has one.
    const planRelation = planChildren[0]?.relation;
    useEffect(() => {
        if (target?.mode !== "create" || (target.parent.child_courses ?? []).length > 0 || !planRelation) return;
        setAttributes(fromRelation(planRelation));
    }, [target, planRelation]);

    // Types of the parent's current children: siblings are all of one type
    // (legacy parents may already mix some), so a new child must be of theirs.
    const siblingTypes = useMemo(() => {
        if (target?.mode !== "create") return [];
        const types = (target.parent.child_courses ?? []).map(
            ({ child_course: child }) =>
                child.subject_type || subjects.find((subject) => subject.subject_id === child.subject_id)?.subject_type,
        );
        return [...new Set(types.filter((type): type is string => !!type))];
    }, [target, subjects]);

    const typeOptions = useMemo(() => {
        // Every type, in the catalog's order (a type with no subjects in the
        // stage lets you create one here), plus any other type the stage's
        // subjects have; only the siblings' type when the parent has children.
        const all = [
            ...SUBJECT_TYPE_OPTIONS,
            ...[...new Set([...subjects.map((subject) => subject.subject_type), ...siblingTypes].filter(Boolean))]
                .filter((type) => !SUBJECT_TYPE_OPTIONS.some((option) => option.value === type))
                .map((type) => ({ value: type, label: type })),
        ];
        const allowed = allowedTypes ? all.filter((option) => allowedTypes.includes(option.value)) : all;
        return siblingTypes.length > 0 ? allowed.filter((option) => siblingTypes.includes(option.value)) : allowed;
    }, [subjects, siblingTypes, allowedTypes]);

    useEffect(() => {
        if (target?.mode !== "create") return;
        // The curriculum's children's type first, then sub-subjects.
        const planType = planChildren[0]?.subject.subject_type;
        setSubjectType((current) =>
            typeOptions.some((option) => option.value === current)
                ? current
                : planType && typeOptions.some((option) => option.value === planType)
                  ? planType
                  : typeOptions.some((option) => option.value === DEFAULT_SUBJECT_TYPE)
                    ? DEFAULT_SUBJECT_TYPE
                    : (typeOptions[0]?.value ?? ""),
        );
    }, [target, typeOptions, planChildren]);

    // The child's type sets the association type: the edited sub-course's,
    // or the type of the subjects being added.
    const associationType = associationTypeFor(target?.mode === "edit" ? target.child.subject_type : subjectType);

    const changeType = (value: string) => {
        setSubjectType(value);
        setSelected(new Set());
        setNewSubject({ id: "", name: "" });
        setNewAspectOpen(false);
        setPendingSubjects([]);
    };

    const isRecord = subjectType === RECORD_TYPE;
    // An aspect or a skill (created for the group only), or null.
    const groupOnly: GroupOnlyType | null = GROUP_ONLY_TYPES[subjectType] ?? null;
    const isGroupOnly = !!groupOnly;

    // Where the list comes from: the curriculum when it has children of this
    // type under the parent, the catalog otherwise.
    const planOfType = planChildren.filter(
        (child) => child.subject.subject_type === subjectType && child.subject.subject_id !== parent?.subject_id,
    );
    const usingPlan = planOfType.length > 0;
    const listLoading = catalogLoading || plan.loading;

    // The stage has no subject of the chosen type (besides the parent's):
    // offer to create one (aspects: from "Agregar aspecto" above the list).
    const typeIsEmpty =
        target?.mode === "create" &&
        !!subjectType &&
        !isRecord &&
        !listLoading &&
        !usingPlan &&
        !subjects.some(
            (subject) => subject.subject_type === subjectType && subject.subject_id !== target.parent.subject_id,
        ) &&
        pendingSubjects.length === 0;
    // Aspects: the capture opens from "Agregar aspecto" above the list.
    const offerNewSubject = isGroupOnly ? newAspectOpen && !catalogLoading : typeIsEmpty;

    // Records to create: the next free numbers of the parent
    // ("{parent course}-R{n}"), skipping the ones already in the group.
    const recordTotal = Number(recordCount);
    const recordCountValid = Number.isInteger(recordTotal) && recordTotal >= 1 && recordTotal <= MAX_RECORDS;
    const recordNumbers = useMemo(() => {
        if (target?.mode !== "create" || !recordCountValid) return [];
        const used = new Set(
            (target.parent.child_courses ?? [])
                .map((child) => child.child_course.record_number)
                .filter((n): n is number => n != null),
        );
        const numbers: number[] = [];
        for (let n = 1; numbers.length < recordTotal; n++)
            if (!used.has(n) && !existingCourseIds.has(`${target.parent.course_id}${recordSuffix(n)}`)) numbers.push(n);
        return numbers;
    }, [target, recordCountValid, recordTotal, existingCourseIds]);

    // Key of the next aspect (skill) created here: the first free
    // "{parent}-A{n}" ("-H{n}").
    const groupLetter = groupOnly?.letter;
    const nextAspectId = useMemo(() => {
        if (target?.mode !== "create" || !groupLetter) return "";
        const base = target.parent.subject_id;
        const suffix = (n: number) => `-${groupLetter}${n}`;
        const pattern = new RegExp(`^${escapeRegExp(base)}-${groupLetter}(\\d+)$`);
        const used = new Set(
            [...subjects, ...pendingSubjects]
                .map((subject) => pattern.exec(subject.subject_id)?.[1])
                .filter((n): n is string => n != null)
                .map(Number),
        );
        let n = 1;
        while (used.has(n) || existingCourseIds.has(`${target.parent.course_id}${suffix(n)}`)) n++;
        return `${base}${suffix(n)}`;
    }, [target, groupLetter, subjects, pendingSubjects, existingCourseIds]);

    // Adds the captured subject to the list, selected. It's created in the
    // catalog when the sub-courses are saved.
    const handleAddPending = () => {
        const subjectId = isGroupOnly ? nextAspectId : newSubject.id.trim();
        const subjectName = newSubject.name.trim();
        if (!subjectId || !subjectName)
            return setError(
                groupOnly ? `Escribe el nombre ${groupOnly.ofThe}` : "Escribe la clave y el nombre de la materia",
            );
        if (!stageKey) return setError("El grupo no tiene nivel académico");
        if ([...subjects, ...pendingSubjects].some((subject) => subject.subject_id === subjectId))
            return setError(`Ya existe una materia con la clave ${subjectId}`);
        setError(null);
        setPendingSubjects((prev) => [
            ...prev,
            {
                subject_id: subjectId,
                subject_name: subjectName,
                subject_type: subjectType,
                academic_stage_id: stageKey,
            },
        ]);
        setSelected((prev) => new Set([...prev, subjectId]));
        setNewSubject({ id: "", name: "" });
        setNewAspectOpen(false);
    };

    const removePending = useCallback((subjectId: string) => {
        setPendingSubjects((prev) => prev.filter((subject) => subject.subject_id !== subjectId));
        setSelected((prev) => new Set([...prev].filter((id) => id !== subjectId)));
    }, []);

    const items = useMemo<ChecklistItem[]>(() => {
        if (target?.mode !== "create" || !subjectType) return [];
        const term = normalizeText(search.trim());
        const pendingItems = pendingSubjects.map((subject) => ({
            id: subject.subject_id,
            name: subject.subject_name,
            code: subject.subject_id,
            cells: [
                <span key="type" className="flex items-center gap-1">
                    <span className="badge badge-info badge-sm">nuevo</span>
                    <button
                        className="btn btn-ghost btn-xs btn-square"
                        title="Quitar"
                        aria-label={`Quitar ${subject.subject_name}`}
                        onClick={(e) => {
                            e.stopPropagation();
                            removePending(subject.subject_id);
                        }}>
                        <span className="iconify lucide--x size-4"></span>
                    </button>
                </span>,
                plan.curriculum ? (
                    <span key="origin" className="badge badge-ghost badge-sm">
                        Fuera del plan
                    </span>
                ) : null,
            ],
        }));
        const matches = (subject: SubjectRead) =>
            !term || normalizeText(`${subject.subject_name} ${subject.subject_id}`).includes(term);
        const origin = (inPlan: boolean) =>
            plan.curriculum ? (
                <span key="origin" className={`badge badge-sm ${inPlan ? "badge-primary badge-soft" : "badge-ghost"}`}>
                    {inPlan ? "En el plan" : "Fuera del plan"}
                </span>
            ) : null;
        const planItems = planOfType
            .map((child) => child.subject)
            .filter(matches)
            .map((subject) => ({
                id: subject.subject_id,
                name: subject.subject_name,
                code: subject.subject_id,
                addedNote: existingCourseIds.has(courseIdFor(subject.subject_id)) ? "ya está en el grupo" : undefined,
                cells: [
                    <span key="type" className="badge badge-ghost badge-sm">
                        {subjectTypeLabel(subject.subject_type)}
                    </span>,
                    origin(true),
                ],
            }));
        // The catalog: alone when the curriculum has nothing of this type,
        // after the curriculum's subjects with "Mostrar todo el catálogo".
        const showCatalog = !usingPlan || showAll;
        const catalogItems = subjects
            .filter(
                (subject) =>
                    showCatalog &&
                    subject.subject_type === subjectType &&
                    subject.subject_id !== target.parent.subject_id &&
                    !planIds.has(subject.subject_id),
            )
            .filter(matches)
            .sort(
                (a, b) =>
                    a.subject_name.trim().localeCompare(b.subject_name.trim(), "es", { sensitivity: "base" }) ||
                    a.subject_id.localeCompare(b.subject_id, "es", { numeric: true }),
            )
            .map((subject) => ({
                id: subject.subject_id,
                name: subject.subject_name.trim(),
                code: subject.subject_id,
                addedNote: existingCourseIds.has(courseIdFor(subject.subject_id)) ? "ya está en el grupo" : undefined,
                cells: [
                    <span key="type" className="badge badge-ghost badge-sm">
                        {subjectTypeLabel(subject.subject_type)}
                    </span>,
                    origin(false),
                ],
            }));
        return [...pendingItems, ...planItems, ...catalogItems];
    }, [
        target,
        subjects,
        pendingSubjects,
        removePending,
        subjectType,
        search,
        existingCourseIds,
        plan.curriculum,
        planOfType,
        planIds,
        usingPlan,
        showAll,
    ]);

    const updateAttribute = (key: keyof AttributesState, patch: Partial<AttributeState>) =>
        setAttributes((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

    // The parent's other children (the edited one excluded).
    const siblings = useMemo(
        () =>
            (target?.parent.child_courses ?? []).filter(
                (child) => target?.mode !== "edit" || child.child_course.course_id !== target.child.course_id,
            ),
        [target],
    );
    // Their weights: as they are, or as they'd be with the new aggregation.
    const weightsUsed = useMemo(
        () =>
            changeAll
                ? attributeWeightTotals(
                      siblings.map((child) => withAggregation(fromRelation(child.relationship_data), attributes)),
                  )
                : siblingWeights(siblings.map((child) => child.relationship_data)),
        [siblings, changeAll, attributes],
    );

    // Before adding children with a new aggregation, the existing ones take
    // it (each keeps its weights): all at once, through one of them.
    const changeSiblings = async () => {
        if (!changeAll || !target || !siblings.length) return;
        const first = siblings[0];
        await updateChildCourseRelation({
            schoolId: getOrgConfig().schoolId,
            parentCourseId: target.parent.course_id,
            childCourseId: first.child_course.course_id,
            payload: toRelationPayload(
                first.relationship_data.association_type ?? associationTypeFor(first.child_course.subject_type),
                withAggregation(fromRelation(first.relationship_data), attributes),
            ),
            applyToSiblings: true,
        });
    };

    // Every selected subject gets the same weight.
    const addCount = isRecord ? recordNumbers.length : selected.size;
    const childCount = target?.mode === "create" ? Math.max(1, addCount) : 1;

    // Sub-courses copy the parent's group data and position, like the
    // existing ones; name, type and catalog fields come from the subject.
    const buildDto = (
        subject: SubjectRead,
        parentCourse: CourseTreeNode,
        curriculumId: string | null,
    ): CourseCreate => ({
        school_id: parentCourse.school_id,
        name: subject.subject_name.trim(),
        group_id: parentCourse.group_id,
        subject_id: subject.subject_id,
        subject_type: subject.subject_type,
        academic_year_id: parentCourse.academic_year_id,
        academic_stage_id: parentCourse.academic_stage_id,
        type: "COURSE",
        is_root: false,
        divisible: false,
        label_group_id: parentCourse.label_group_id,
        academic_program_id: parentCourse.academic_program_id,
        academic_modality_id: parentCourse.academic_modality_id,
        program_year_id: parentCourse.program_year_id,
        academy_id: subject.academy_id ?? null,
        department_id: subject.department_id ?? null,
        category_id: subject.category_id ?? null,
        faculty_id: subject.faculty_id ?? null,
        position: parentCourse.position,
        // Only sub-courses taken from the curriculum point to it.
        curriculum_id: courseCurriculumId(curriculumId),
    });

    const handleSave = async () => {
        if (!target) return;
        const validationError =
            target.mode === "create" && isRecord && !recordCountValid
                ? `Escribe cuántos registros agregar (1 a ${MAX_RECORDS})`
                : target.mode === "create" && !isRecord && selected.size === 0
                  ? "Selecciona al menos una materia"
                  : (validateAttributes(attributes) ?? validateWeightTotals(attributes, weightsUsed, childCount));
        if (validationError) return setError(validationError);
        const { schoolId } = getOrgConfig();
        const payload = toRelationPayload(associationType, attributes);
        setError(null);
        setFailures([]);
        setSaving(true);

        if (target.mode === "edit") {
            try {
                await updateChildCourseRelation({
                    schoolId,
                    parentCourseId: target.parent.course_id,
                    childCourseId: target.child.course_id,
                    payload,
                    applyToSiblings: changeAll,
                });
                onSaved(null, true);
            } catch (err) {
                setError(getApiErrorMessage(err, "Error al guardar el sub-curso"));
            } finally {
                setSaving(false);
            }
            return;
        }

        try {
            await changeSiblings();
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cambiar la agregación de los sub-cursos"));
            setSaving(false);
            return;
        }

        const failed: string[] = [];
        let added = 0;

        if (isRecord) {
            const parentCourse = target.parent;
            for (const [i, recordNumber] of recordNumbers.entries()) {
                setProgress(`Agregando registro ${i + 1} de ${recordNumbers.length}`);
                try {
                    await associateChildCourse({
                        schoolId,
                        parentCourseId: parentCourse.course_id,
                        childCourseId: `${parentCourse.course_id}${recordSuffix(recordNumber)}`,
                        payload,
                        recordNumber,
                    });
                    added++;
                } catch (err) {
                    failed.push(`Registro ${recordNumber}: ${getApiErrorMessage(err, "error")}`);
                }
            }
            setSaving(false);
            setProgress(null);
            const message = added === 1 ? "Se agregó 1 registro" : `Se agregaron ${added} registros`;
            if (failed.length > 0)
                setFailures([added ? `${message}, pero hubo errores:` : "No se pudo agregar:", ...failed]);
            onSaved(message, failed.length === 0);
            return;
        }

        const userId = personId ? String(personId) : undefined;
        const pendingIds = new Set(pendingSubjects.map((subject) => subject.subject_id));
        // Curriculum subjects first: their data wins over the catalog's.
        const seen = new Set<string>();
        const toAdd = [...pendingSubjects, ...planOfType.map((child) => child.subject), ...subjects].filter(
            (subject) =>
                selected.has(subject.subject_id) && !seen.has(subject.subject_id) && seen.add(subject.subject_id),
        );
        const curriculumId = plan.curriculum?.curriculum_id ?? null;
        const created: string[] = [];
        for (const [i, subject] of toAdd.entries()) {
            setProgress(`Agregando ${i + 1} de ${toAdd.length}: ${subject.subject_name.trim()}`);
            const childCourseId = courseIdFor(subject.subject_id);
            try {
                // Aspects and skills captured here only get their course: they
                // aren't added to the subject catalog (nor to the curriculum).
                // Other captured subjects are created in the catalog first.
                const groupAspect = pendingIds.has(subject.subject_id) && subject.subject_type in GROUP_ONLY_TYPES;
                if (pendingIds.has(subject.subject_id) && !groupAspect) {
                    const saved = await createSubject({
                        schoolId,
                        dto: {
                            school_id: String(schoolId),
                            subject_id: subject.subject_id,
                            subject_name: subject.subject_name,
                            subject_type: subject.subject_type,
                            academic_stage_id: subject.academic_stage_id,
                            created_by: userId,
                            modified_by: userId,
                        },
                    });
                    onSubjectCreated({ ...saved, subject_type: saved.subject_type || subject.subject_type });
                    created.push(subject.subject_id);
                }
                if (!existingCourseIds.has(childCourseId))
                    await createCourse({
                        schoolId,
                        dto: buildDto(
                            subject,
                            target.parent,
                            // In the parent's curriculum children: part of the plan.
                            !groupAspect && planIds.has(subject.subject_id) ? curriculumId : null,
                        ),
                    });
                await associateChildCourse({
                    schoolId,
                    parentCourseId: target.parent.course_id,
                    childCourseId,
                    payload,
                });
                if (groupAspect) created.push(subject.subject_id);
                added++;
            } catch (err) {
                failed.push(
                    `${subject.subject_name.trim()} (${subject.subject_id}): ${getApiErrorMessage(err, "error")}`,
                );
            }
        }
        // Done with: the captured subjects now in the catalog, and the
        // aspects whose sub-course was added.
        setPendingSubjects((prev) => prev.filter((subject) => !created.includes(subject.subject_id)));
        setSaving(false);
        setProgress(null);
        const message = added === 1 ? "Se agregó 1 sub-curso" : `Se agregaron ${added} sub-cursos`;
        if (failed.length > 0) {
            setFailures([added ? `${message}, pero hubo errores:` : "No se pudo agregar:", ...failed]);
            setSelected(new Set());
        }
        onSaved(message, failed.length === 0);
    };

    const newSubjectPanel = offerNewSubject && (
        <div className="border-base-300 rounded-box mt-4 border p-4">
            <h4 className="text-sm font-semibold">
                {groupOnly ? groupOnly.newLabel : `Nueva materia de tipo ${subjectTypeLabel(subjectType)}`}
            </h4>
            <p className="text-base-content/60 mt-1 text-xs">
                {groupOnly
                    ? `Queda en la lista, ${groupOnly.selected}; su curso se crea al dar Agregar. Solo es del grupo: no se agrega a Materias ni al plan de estudios.`
                    : `Queda en la lista, seleccionada; se crea en el catálogo de materias del nivel ${stageKey} al dar Agregar.`}
            </p>
            <div
                className={`mt-2 grid grid-cols-1 items-end gap-4 ${isGroupOnly ? "md:grid-cols-[1fr_auto]" : "md:grid-cols-[1fr_2fr_auto]"}`}>
                {!isGroupOnly && (
                    <TextField
                        label="Clave *"
                        value={newSubject.id}
                        onChange={(id) => setNewSubject((prev) => ({ ...prev, id }))}
                        disabled={saving}
                    />
                )}
                <TextField
                    label="Nombre *"
                    value={newSubject.name}
                    onChange={(name) => setNewSubject((prev) => ({ ...prev, name }))}
                    disabled={saving}
                    hint={isGroupOnly ? `Clave: ${nextAspectId}` : undefined}
                />
                <button
                    className="btn btn-outline"
                    onClick={handleAddPending}
                    disabled={saving || (!isGroupOnly && !newSubject.id.trim()) || !newSubject.name.trim()}>
                    Añadir a la lista
                </button>
            </div>
        </div>
    );

    if (!target) return null;
    const isEdit = target.mode === "edit";
    // Every child of a course shares the association type, attributes and
    // aggregation (copied from a sibling when the modal opens): they're fixed
    // whenever there is another child; only weights stay editable.
    const locked = siblings.length > 0 && !changeAll;

    return (
        <div className="modal modal-open">
            <div className={`modal-box flex max-h-[90vh] flex-col ${isEdit ? "max-w-2xl" : "max-w-3xl"}`}>
                <h3 className="text-lg font-bold">{isEdit ? "Editar sub-curso" : "Agregar sub-cursos"}</h3>
                <p className="text-base-content/70 mt-1 text-sm">
                    Curso padre: <span className="font-medium">{target.parent.name}</span> ({target.parent.subject_id})
                </p>

                <div className="mt-4">
                    <ErrorAlert message={error} />
                </div>
                <ErrorList errors={failures} />

                <div className="min-h-0 flex-1 overflow-y-auto">
                    {isEdit ? (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div className="form-control">
                                <label className="label">
                                    <span className="label-text">Sub-curso</span>
                                </label>
                                <div className="input input-bordered flex w-full items-center">
                                    {target.child.name} ({target.child.subject_id})
                                </div>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <SelectField
                                    label="Tipo de materia"
                                    value={subjectType}
                                    options={typeOptions}
                                    onChange={changeType}
                                    placeholder={catalogLoading ? "Cargando materias..." : "Selecciona un tipo"}
                                    disabled={saving || catalogLoading}
                                    hint={
                                        siblingTypes.length > 0
                                            ? `Sus sub-cursos son de tipo ${siblingTypes.map(subjectTypeLabel).join(" y ")}: los nuevos deben ser del mismo tipo.`
                                            : undefined
                                    }
                                />
                                {!isRecord && <SearchField value={search} onChange={setSearch} />}
                            </div>
                            {isRecord ? (
                                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <TextField
                                        label="Número de registros a agregar *"
                                        type="number"
                                        value={recordCount}
                                        onChange={setRecordCount}
                                        disabled={saving}
                                        hint={
                                            recordCountValid
                                                ? `Se crean como registros de ${target.parent.name} (${recordNumbers
                                                      .map((n) => `${target.parent.subject_id}${recordSuffix(n)}`)
                                                      .join(", ")}).`
                                                : `De 1 a ${MAX_RECORDS}.`
                                        }
                                    />
                                </div>
                            ) : (
                                <>
                                    {isGroupOnly && (
                                        <div className="mt-4 flex justify-end">
                                            <button
                                                className={`btn ${newAspectOpen ? "btn-ghost" : "btn-primary"}`}
                                                aria-expanded={newAspectOpen}
                                                onClick={() => setNewAspectOpen((open) => !open)}
                                                disabled={saving || catalogLoading}>
                                                <span
                                                    className={`iconify size-5 ${newAspectOpen ? "lucide--x" : "lucide--plus"}`}></span>
                                                {newAspectOpen ? "Cancelar" : `Agregar ${groupOnly?.one}`}
                                            </button>
                                        </div>
                                    )}
                                    {isGroupOnly && newSubjectPanel}
                                    {!listLoading && (
                                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                                            <span className="text-base-content/70">
                                                {!plan.curriculum
                                                    ? "El grupo no tiene plan de estudios: se muestra el catálogo de materias."
                                                    : usingPlan
                                                      ? `Sub-materias del plan «${plan.curriculum.curriculum_name}».`
                                                      : `${target.parent.name} no tiene sub-materias de tipo ${subjectTypeLabel(subjectType)} en el plan «${plan.curriculum.curriculum_name}»: se muestra el catálogo de materias.`}
                                            </span>
                                            {usingPlan && (
                                                <label className="flex cursor-pointer items-center gap-2">
                                                    <input
                                                        type="checkbox"
                                                        className="toggle toggle-sm"
                                                        checked={showAll}
                                                        onChange={(e) => setShowAll(e.target.checked)}
                                                        disabled={saving}
                                                    />
                                                    Mostrar todo el catálogo
                                                </label>
                                            )}
                                        </div>
                                    )}
                                    <ErrorAlert message={plan.error} />
                                    <div className="mt-3 flex h-72 flex-col">
                                        <SubjectChecklist
                                            columns={plan.curriculum ? ["Tipo", "Origen"] : ["Tipo"]}
                                            items={items}
                                            selected={selected}
                                            onChange={setSelected}
                                            loading={listLoading}
                                            disabled={saving}
                                            emptyText={
                                                typeIsEmpty && groupOnly
                                                    ? `No hay ${groupOnly.many} en el nivel; usa Agregar ${groupOnly.one}.`
                                                    : typeIsEmpty
                                                      ? `No hay materias de tipo ${subjectTypeLabel(subjectType)} en el nivel; crea una abajo.`
                                                      : subjectType
                                                        ? "No hay materias que coincidan"
                                                        : "Selecciona un tipo de materia"
                                            }
                                        />
                                    </div>
                                    {!isGroupOnly && newSubjectPanel}
                                </>
                            )}
                            <p className="text-base-content/60 mt-1 text-xs">
                                Los alumnos inscritos en el curso padre se inscriben también en los nuevos sub-cursos.
                            </p>
                        </>
                    )}

                    <h4 className="text-base-content/70 mt-6 mb-2 text-sm font-semibold uppercase">
                        Cómo se agregan las calificaciones
                    </h4>
                    {siblings.length > 0 && (
                        <label className="mb-3 flex cursor-pointer items-start gap-2 text-sm">
                            <input
                                type="checkbox"
                                className="checkbox checkbox-primary checkbox-sm mt-0.5"
                                checked={changeAll}
                                disabled={saving}
                                onChange={(e) => setChangeAll(e.target.checked)}
                            />
                            <span>
                                Cambiar la agregación de todos los sub-cursos de {target.parent.name} (
                                {siblings.length + (isEdit ? 1 : 0)}
                                {isEdit ? "" : " y los nuevos"})
                                <span className="text-base-content/60 block text-xs">
                                    Atributos y tipo de agregación iguales para todos; cada uno conserva su ponderación
                                    (si un atributo pasa a ponderado, toma la que indiques aquí). Las calificaciones ya
                                    calculadas del curso padre se recalculan al volver a guardar alguna calificación de
                                    sus sub-cursos.
                                </span>
                            </span>
                        </label>
                    )}
                    <RelationAttributesEditor
                        attributes={attributes}
                        onChange={updateAttribute}
                        lockAggregation={locked}
                        weightsUsed={weightsUsed}
                        childCount={childCount}
                    />
                </div>

                <div className="modal-action mt-4 items-center">
                    {!isEdit && (
                        <span className="text-base-content/70 mr-auto text-sm">
                            {progress ??
                                (isRecord
                                    ? `${addCount} registro${addCount === 1 ? "" : "s"}`
                                    : `${selected.size} seleccionada${selected.size === 1 ? "" : "s"}`)}
                        </span>
                    )}
                    <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
                        {failures.length ? "Cerrar" : "Cancelar"}
                    </button>
                    <button
                        className="btn btn-primary"
                        onClick={handleSave}
                        disabled={saving || (!isEdit && addCount === 0)}>
                        {saving ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : isEdit ? (
                            "Actualizar"
                        ) : (
                            `Agregar (${addCount})`
                        )}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onClose()}></div>
        </div>
    );
}
