import { useCallback, useEffect, useMemo, useState } from "react";

import { CourseTreeNode } from "@/interfaces/ICourse";
import { CurriculumRead } from "@/interfaces/ICurriculum";
import { CurriculumSubjectRead } from "@/interfaces/ICurriculumSubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGroupCourseTree } from "@/services/course.service";
import { getCurriculum } from "@/services/curriculum.service";
import { getAllCurriculumSubjects } from "@/services/curriculumSubject.service";
import { deleteSubCourse, recalculateCourseGrades } from "@/services/grade.service";

import { ChildCourseTarget } from "../../groups/components/ChildCourseModal";
import { GroupCurriculum, useStageCatalog } from "../../groups/hooks";
import { subjectTypeLabel } from "../../subjects/constants";
import { SheetNode, descendants, isRecord } from "../lib/sheet";
import { GradeCapture } from "./useGradeCapture";

// Sub-courses the capture adds and deletes: they only organize how a course
// is graded. Other types (sub-subjects...) are managed from the group.
export const SUB_COURSE_TYPES = ["EVALUACION_CONTINUA", "ASPECTO", "HABILIDAD", "REGISTRO"];

export const subCourseTypesLabel = SUB_COURSE_TYPES.map(subjectTypeLabel)
    .join(", ")
    .replace(/, ([^,]+)$/, " o $1");

const typeOf = (node: SheetNode) => (isRecord(node.course, node.relation) ? "REGISTRO" : node.course.subject_type);

// A course takes sub-courses of these types when it has none, or all of its
// sub-courses are of them (siblings share one type; the modal keeps to it).
export const canAddSubCourses = (node: SheetNode) =>
    !isRecord(node.course, node.relation) &&
    [...node.children, ...node.records].every((child) => SUB_COURSE_TYPES.includes(typeOf(child) ?? ""));

// How a sub-course is named in messages. A record has its parent's name, so
// it goes by its number ("el Registro 2"); the others by their own name.
const NOUNS: Record<string, { article: string; one: string; many: string }> = {
    REGISTRO: { article: "el", one: "registro", many: "registros" },
    EVALUACION_CONTINUA: { article: "la", one: "evaluación continua", many: "evaluaciones continuas" },
    ASPECTO: { article: "el", one: "aspecto", many: "aspectos" },
    HABILIDAD: { article: "la", one: "habilidad", many: "habilidades" },
};

export const describeSubCourse = (node: SheetNode) => {
    const type = typeOf(node) ?? "";
    const noun = NOUNS[type] ?? { article: "el", one: "sub-curso", many: "sub-cursos" };
    const record = type === "REGISTRO";
    const number = node.course.record_number;
    return {
        ...noun,
        // "Registro 2", or the course's name
        name: record ? `Registro${number != null && number !== "" ? ` ${number}` : ""}` : node.course.name,
        // the name already says it is a record
        phrase: record ? noun.article : `${noun.article} ${noun.one}`,
    };
};

export const canDeleteSubCourse = (node: SheetNode) => !!node.parentId && SUB_COURSE_TYPES.includes(typeOf(node) ?? "");

const findCourse = (nodes: CourseTreeNode[], courseId: string): CourseTreeNode | null => {
    for (const node of nodes) {
        if (node.course_id === courseId) return node;
        const found = findCourse(
            (node.child_courses ?? []).map(({ child_course }) => child_course),
            courseId,
        );
        if (found) return found;
    }
    return null;
};

const allIds = (nodes: CourseTreeNode[]): string[] =>
    nodes.flatMap((node) => [
        node.course_id,
        ...allIds((node.child_courses ?? []).map(({ child_course }) => child_course)),
    ]);

// The curriculum of the course's root in the group, for the modal's list.
const useCoursePlan = (curriculumId: string | null, enabled: boolean): GroupCurriculum => {
    const [curriculum, setCurriculum] = useState<CurriculumRead | null>(null);
    const [nodes, setNodes] = useState<CurriculumSubjectRead[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        setCurriculum(null);
        setNodes([]);
        setError(null);
        if (!enabled || !curriculumId) return;
        let cancelled = false;
        const { schoolId } = getOrgConfig();
        setLoading(true);
        Promise.all([getCurriculum({ schoolId, curriculumId }), getAllCurriculumSubjects({ schoolId, curriculumId })])
            .then(([data, subjects]) => {
                if (cancelled) return;
                setCurriculum(data);
                setNodes(subjects);
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar el plan de estudios")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [curriculumId, enabled]);
    return { curriculum, nodes, loading, error };
};

// Adding sub-courses (with the groups' modal) and deleting them from the
// capture. Both reload the capture, whose grades are recalculated.
export const useSubCourses = (capture: GradeCapture) => {
    const [target, setTarget] = useState<ChildCourseTarget | null>(null);
    const [roots, setRoots] = useState<CourseTreeNode[]>([]);
    const [opening, setOpening] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<SheetNode | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const parent = target?.parent ?? null;
    const creating = target?.mode === "create";
    const catalog = useStageCatalog(parent?.academic_stage_id, creating);
    // Sub-courses usually have no curriculum: it is their root's in the group.
    const curriculumId = useMemo(() => {
        if (!parent) return null;
        const root = roots.find((candidate) => findCourse([candidate], parent.course_id));
        const id = parent.curriculum_id ?? root?.curriculum_id;
        return id != null ? String(id) : null;
    }, [parent, roots]);
    const plan = useCoursePlan(curriculumId, creating);
    const existingCourseIds = useMemo(() => new Set(allIds(roots)), [roots]);

    useEffect(() => {
        setError(null);
    }, [capture.sheet]);

    // The modal works on the group's course tree: loaded fresh each time.
    const openAdd = async (node: SheetNode) => {
        try {
            setOpening(true);
            setError(null);
            const tree = await getGroupCourseTree({
                schoolId: getOrgConfig().schoolId,
                academicYearId: node.course.academic_year_id,
                groupId: node.course.group_id,
            });
            const course = findCourse(tree, node.course.course_id);
            if (!course) throw new Error(`No se encontró ${node.course.name} en el grupo`);
            setRoots(tree);
            setTarget({ mode: "create", parent: course });
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo abrir el curso"));
        } finally {
            setOpening(false);
        }
    };

    const closeAdd = () => setTarget(null);

    // After adding: averages now count the new sub-courses.
    const afterAdd = async (message: string | null, close: boolean) => {
        const courseId = target?.parent.course_id;
        if (close) setTarget(null);
        if (!courseId) return;
        try {
            await recalculateCourseGrades({ schoolId: getOrgConfig().schoolId, courseId });
        } catch (err) {
            setError(
                getApiErrorMessage(err, "Se agregaron los sub-cursos, pero no se recalcularon las calificaciones"),
            );
        }
        await capture.reload();
        if (message) capture.showMessage(`${message}. Las calificaciones del curso se recalcularon.`);
    };

    const requestDelete = (node: SheetNode) => {
        setDeleteError(null);
        setDeleteTarget(node);
    };
    const closeDelete = () => {
        if (!deleting) setDeleteTarget(null);
    };

    const confirmDelete = useCallback(async () => {
        const node = deleteTarget;
        if (!node?.parentId) return;
        try {
            setDeleting(true);
            setDeleteError(null);
            const result = await deleteSubCourse({
                schoolId: getOrgConfig().schoolId,
                parentCourseId: node.parentId,
                childCourseId: node.course.course_id,
            });
            // Leaving the deleted course (or a course below it).
            const gone = new Set([node, ...descendants(node)].map((n) => n.course.course_id));
            if (capture.current && gone.has(capture.current.course.course_id)) capture.navigate(node.parentId);
            setDeleteTarget(null);
            await capture.reload();
            capture.showMessage(
                `Se eliminó ${describeSubCourse(node).phrase} ${describeSubCourse(node).name}` +
                    (result.deleted_courses > 1
                        ? ` con ${result.deleted_courses - 1} ${result.deleted_courses === 2 ? "sub-curso" : "sub-cursos"}`
                        : "") +
                    (result.deleted_grades > 0
                        ? ` y ${result.deleted_grades} ${result.deleted_grades === 1 ? "calificación" : "calificaciones"}`
                        : "") +
                    ". Las calificaciones del curso superior se recalcularon.",
            );
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "No se pudo eliminar el sub-curso"));
        } finally {
            setDeleting(false);
        }
    }, [deleteTarget, capture]);

    return {
        target,
        openAdd,
        closeAdd,
        afterAdd,
        opening,
        error,
        catalog,
        plan,
        existingCourseIds,
        deleteTarget,
        requestDelete,
        closeDelete,
        confirmDelete,
        deleting,
        deleteError,
    };
};

export type SubCourses = ReturnType<typeof useSubCourses>;
