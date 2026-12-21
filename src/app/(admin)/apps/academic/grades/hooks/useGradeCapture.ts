import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CurriculumRead } from "@/interfaces/ICurriculum";
import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";
import { GradeCreate, GradeSheet } from "@/interfaces/IGrade";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getCurriculum } from "@/services/curriculum.service";
import {
    CaptureRole,
    FormulaWarning,
    RecalcFailure,
    deleteGrade,
    deleteOwnGrades,
    deleteSubGrades,
    getGradeSheet,
    getRecalcStatus,
    saveGrades,
} from "@/services/grade.service";
import { useAuthStore } from "@/store/useAuthStore";

import { GradeFileError, ParsedGradeFile } from "../lib/gradeFile";
import { MarkFormat, markFormat, markPayload } from "../lib/gradeFormat";
import {
    ATTRIBUTE_KEYS,
    CaptureMode,
    GradeBounds,
    SheetNode,
    Values,
    buildTree,
    captureMode,
    checkCell,
    gradeKey,
    indexGrades,
    isEditable,
    pathTo,
    toValues,
} from "../lib/sheet";

// What loading a file did: changed (course, student) pairs, students of the
// file not in the course, and changed cells that can't be typed in.
export interface ImportResult {
    changes: number;
    unknownStudents: number;
    ignoredCells: number;
}

type Edits = Map<string, Partial<Values>>; // gradeKey -> changed attributes

const splitKey = (key: string) => {
    const [courseId, personId] = key.split("|");
    return { courseId, personId };
};

// The capture of a course and everything below it in a term. Changes are
// kept per course and student while navigating the tree, and saved together;
// saving recomputes the parent courses up to the root.
// `mode`: the teacher's capture (bound by the term's dates, checked by the
// API too) or the administrative one.
export const useGradeCapture = (courseId: string, termId: string, mode: CaptureRole = "TEACHER") => {
    const [sheet, setSheet] = useState<GradeSheet | null>(null);
    const [currentId, setCurrentId] = useState(courseId);
    const [edits, setEdits] = useState<Edits>(new Map());
    const [directOverrides, setDirectOverrides] = useState<Set<string>>(new Set());
    const [curriculum, setCurriculum] = useState<CurriculumRead | null>(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [savedMessage, setSavedMessage] = useState<string | null>(null);
    // The calculated grades the formulas of their terms couldn't calculate.
    const [formulaWarnings, setFormulaWarnings] = useState<FormulaWarning[]>([]);
    // The calculated terms (and formulas of other subjects) the API is still
    // calculating from the grades saved: from when and for whom to ask.
    const [recalc, setRecalc] = useState<{ since: string; personIds: string[] } | null>(null);
    // The calculations the queue couldn't do (their terms weren't calculated).
    const [recalcFailures, setRecalcFailures] = useState<RecalcFailure[]>([]);
    const requestSeq = useRef(0);

    const load = useCallback(
        async (keepPosition = false) => {
            const seq = ++requestSeq.current;
            if (!keepPosition) {
                setSheet(null);
                setCurrentId(courseId);
                setDirectOverrides(new Set());
            }
            setEdits(new Map());
            if (!courseId || !termId) return;
            try {
                setLoading(true);
                setError(null);
                const data = await getGradeSheet({ schoolId: getOrgConfig().schoolId, courseId, termId });
                if (seq === requestSeq.current) setSheet(data);
            } catch (err) {
                if (seq === requestSeq.current) setError(getApiErrorMessage(err, "Error al cargar las calificaciones"));
            } finally {
                if (seq === requestSeq.current) setLoading(false);
            }
        },
        [courseId, termId],
    );

    useEffect(() => {
        setSaveError(null);
        setSavedMessage(null);
        load();
    }, [load]);

    const tree = useMemo(() => (sheet ? buildTree(sheet) : null), [sheet]);
    const grades = useMemo(() => indexGrades(sheet?.grades ?? []), [sheet]);
    const students = sheet?.students ?? [];

    // The curriculum's scale: for courses whose grade format has none.
    const curriculumId = tree?.root.course.curriculum_id != null ? String(tree.root.course.curriculum_id) : "";
    useEffect(() => {
        setCurriculum(null);
        if (!curriculumId) return;
        let cancelled = false;
        getCurriculum({ schoolId: getOrgConfig().schoolId, curriculumId })
            .then((data) => !cancelled && setCurriculum(data))
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [curriculumId]);

    const curriculumBounds = useMemo<GradeBounds | null>(
        () =>
            // Older curricula keep a scale, used when no grade config applies.
            curriculum?.min_grade != null &&
            curriculum.max_grade != null &&
            curriculum.min_passed_grade != null &&
            curriculum.max_grade > curriculum.min_grade
                ? { min: curriculum.min_grade, passing: curriculum.min_passed_grade, max: curriculum.max_grade }
                : null,
        [curriculum],
    );

    // How each course's mark is captured and shown (its grade config).
    const formats = useMemo(() => {
        const result = new Map<string, MarkFormat>();
        sheet?.courses.forEach((course) =>
            result.set(course.course_id, markFormat(course.grade_format, curriculumBounds)),
        );
        return result;
    }, [sheet, curriculumBounds]);

    const formatOf = useCallback(
        (courseId: string): MarkFormat => formats.get(courseId) ?? markFormat(undefined, curriculumBounds),
        [formats, curriculumBounds],
    );

    const modes = useMemo(() => {
        const result = new Map<string, CaptureMode>();
        tree?.byId.forEach((node, id) => result.set(id, captureMode(node, grades, directOverrides)));
        return result;
    }, [tree, grades, directOverrides]);

    const modeOf = useCallback((node: SheetNode) => modes.get(node.course.course_id) ?? "calculated", [modes]);

    // A course below one graded directly is ignored: grading it would bring
    // back the calculation of that ancestor.
    const ignoredBy = useCallback(
        (node: SheetNode): SheetNode | null => {
            if (!tree) return null;
            const ancestors = pathTo(tree, node.course.course_id).slice(0, -1);
            return (
                ancestors.find(
                    (ancestor) =>
                        modeOf(ancestor) === "direct" && (ancestor.children.length > 0 || ancestor.records.length > 0),
                ) ?? null
            );
        },
        [tree, modeOf],
    );

    const current = tree?.byId.get(currentId) ?? tree?.root ?? null;
    const bounds = current ? formatOf(current.course.course_id).bounds : curriculumBounds;
    const path = useMemo(() => (tree && current ? pathTo(tree, current.course.course_id) : []), [tree, current]);

    const original = useCallback(
        (courseId: string, personId: string) => toValues(grades.get(gradeKey(courseId, personId))),
        [grades],
    );

    const valueOf = useCallback(
        (courseId: string, personId: string, attribute: GradeAttributeKey) => {
            const edit = edits.get(gradeKey(courseId, personId))?.[attribute];
            return edit ?? original(courseId, personId)[attribute];
        },
        [edits, original],
    );

    const isChanged = useCallback(
        (courseId: string, personId: string, attribute: GradeAttributeKey) => {
            const edit = edits.get(gradeKey(courseId, personId))?.[attribute];
            return edit !== undefined && edit.trim() !== original(courseId, personId)[attribute];
        },
        [edits, original],
    );

    const setValue = (courseId: string, personId: string, attribute: GradeAttributeKey, value: string) => {
        setSavedMessage(null);
        setEdits((prev) => {
            const next = new Map(prev);
            const key = gradeKey(courseId, personId);
            next.set(key, { ...next.get(key), [attribute]: value });
            return next;
        });
    };

    // Changed (course, student) pairs.
    const dirtyKeys = useMemo(
        () =>
            [...edits.keys()].filter((key) => {
                const { courseId, personId } = splitKey(key);
                return ATTRIBUTE_KEYS.some((attribute) => isChanged(courseId, personId, attribute));
            }),
        [edits, isChanged],
    );

    const dirtyCourses = useMemo(() => new Set(dirtyKeys.map((key) => splitKey(key).courseId)), [dirtyKeys]);

    const errorCount = useMemo(
        () =>
            dirtyKeys.reduce((count, key) => {
                const { courseId, personId } = splitKey(key);
                return (
                    count +
                    ATTRIBUTE_KEYS.filter(
                        (attribute) =>
                            checkCell(attribute, valueOf(courseId, personId, attribute), formatOf(courseId))?.level ===
                            "error",
                    ).length
                );
            }, 0),
        [dirtyKeys, valueOf, formatOf],
    );

    const discardChanges = () => setEdits(new Map());

    // Loads a file exported from this capture as unsaved changes (only the
    // cells that differ and can be typed in now), and goes to its course.
    const applyFile = (file: ParsedGradeFile): ImportResult => {
        if (!tree || !sheet) throw new GradeFileError("La captura no está cargada.");
        if (file.termId !== termId || file.courseId !== sheet.course_id)
            throw new GradeFileError(
                `El archivo es de otro curso o periodo (${file.courseId}, periodo ${file.termId}). ` +
                    "Selecciona ese curso y periodo, o exporta el archivo de esta captura.",
            );
        const enrolled = new Set(students.map((student) => student.person_id));
        const unknown = new Set<string>();
        const changed = new Set<string>();
        const next: Edits = new Map(edits);
        let ignored = 0;
        file.cells.forEach(({ courseId, personId, attribute, value }) => {
            if (!enrolled.has(personId)) {
                unknown.add(personId);
                return;
            }
            const node = tree.byId.get(courseId);
            if (!node) return;
            if (value === valueOf(courseId, personId, attribute).trim()) return;
            if (ignoredBy(node) || !isEditable(modeOf(node))) {
                ignored++;
                return;
            }
            const key = gradeKey(courseId, personId);
            next.set(key, { ...next.get(key), [attribute]: value });
            changed.add(key);
        });
        setEdits(next);
        setSavedMessage(null);
        setSaveError(null);
        if (tree.byId.has(file.currentCourseId)) setCurrentId(file.currentCourseId);
        return {
            changes: changed.size,
            unknownStudents: unknown.size + file.unknownRows,
            ignoredCells: ignored,
        };
    };

    // Until the API calculates them, then adds the formulas that failed.
    useEffect(() => {
        if (!recalc) return;
        let stopped = false;
        let timer: ReturnType<typeof setTimeout>;
        const poll = async () => {
            try {
                const status = await getRecalcStatus({
                    schoolId: getOrgConfig().schoolId,
                    personIds: recalc.personIds,
                    since: recalc.since,
                });
                if (stopped) return;
                if (status.pending === 0) {
                    if (status.warnings.length > 0)
                        setFormulaWarnings((previous) => {
                            const byKey = new Map(
                                previous.map((w) => [`${w.course_id}|${w.term_id}|${w.person_id}`, w]),
                            );
                            status.warnings.forEach((w) => byKey.set(`${w.course_id}|${w.term_id}|${w.person_id}`, w));
                            return [...byKey.values()];
                        });
                    setRecalcFailures(status.failed ?? []);
                    setRecalc(null);
                    return;
                }
            } catch {
                // asked again later
            }
            if (!stopped) timer = setTimeout(poll, 1500);
        };
        timer = setTimeout(poll, 1000);
        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    }, [recalc]);

    const handleSave = async () => {
        if (!tree || dirtyKeys.length === 0) return;
        if (errorCount > 0) {
            setSaveError("Corrige las calificaciones marcadas en rojo antes de guardar");
            return;
        }
        try {
            setSaving(true);
            setSaveError(null);
            setSavedMessage(null);
            setFormulaWarnings([]);
            setRecalcFailures([]);
            const { schoolId } = getOrgConfig();
            const byCourse = new Map<string, string[]>();
            dirtyKeys.forEach((key) => {
                const { courseId, personId } = splitKey(key);
                byCourse.set(courseId, [...(byCourse.get(courseId) ?? []), personId]);
            });

            let saved = 0;
            let rejected = 0;
            const reasons = new Set<string>();
            const warnings = new Map<string, FormulaWarning>();
            let recalcSince: string | null = null;
            const recalcPeople = new Set<string>();
            // Deletions course by course (deepest first); then every grade
            // saved in one request: the API recalculates each parent once,
            // from the deepest course up.
            const ordered = [...byCourse.entries()].sort(
                ([a], [b]) => (tree.byId.get(b)?.depth ?? 0) - (tree.byId.get(a)?.depth ?? 0),
            );
            const payload: GradeCreate[] = [];
            // who captures: the session's person
            const author = useAuthStore.getState().personId;
            const by = author ? String(author) : null;
            for (const [courseId, personIds] of ordered) {
                const course = tree.byId.get(courseId)!.course;
                const values = personIds.map((personId) => ({
                    personId,
                    // The API replaces the whole grade, so send every attribute.
                    values: Object.fromEntries(
                        ATTRIBUTE_KEYS.map((attribute) => [attribute, valueOf(courseId, personId, attribute).trim()]),
                    ) as Values,
                }));
                // Clearing every field of a student removes their grade.
                const toDelete = values.filter(
                    ({ personId, values }) =>
                        ATTRIBUTE_KEYS.every((attribute) => !values[attribute]) &&
                        grades.has(gradeKey(courseId, personId)),
                );
                const deleted = await Promise.all(
                    toDelete.map(({ personId }) =>
                        deleteGrade({ schoolId, gradeId: grades.get(gradeKey(courseId, personId))!.grade_id, mode }),
                    ),
                );
                deleted.forEach(({ formulaWarnings: failed, recalcSince: since }, i) => {
                    failed.forEach((warning) =>
                        warnings.set(`${warning.course_id}|${warning.term_id}|${warning.person_id}`, warning),
                    );
                    if (since) {
                        recalcSince ??= since;
                        recalcPeople.add(toDelete[i].personId);
                    }
                });
                saved += toDelete.length;
                values
                    .filter(({ values }) => ATTRIBUTE_KEYS.some((attribute) => values[attribute]))
                    .forEach(({ personId, values }) =>
                        payload.push({
                            school_id: String(schoolId),
                            academic_year_id: course.academic_year_id,
                            group_id: course.group_id,
                            subject_id: course.subject_id,
                            term_id: termId,
                            person_id: personId,
                            course_id: courseId,
                            created_by: by,
                            modified_by: by,
                            ...(Object.fromEntries(
                                ATTRIBUTE_KEYS.map((attribute) => [attribute, values[attribute] || null]),
                            ) as Record<GradeAttributeKey, string | null>),
                            // a letter or special mark goes in mark_letter
                            ...markPayload(values.mark),
                        }),
                    );
            }
            if (payload.length > 0) {
                const {
                    statuses: result,
                    formulaWarnings: failed,
                    recalcPending,
                    recalcSince: since,
                } = await saveGrades({
                    schoolId,
                    grades: payload,
                    propagate: true,
                    mode,
                });
                if (recalcPending && since) {
                    recalcSince ??= since;
                    payload.forEach(({ person_id }) => recalcPeople.add(person_id));
                }
                failed.forEach((warning) =>
                    warnings.set(`${warning.course_id}|${warning.term_id}|${warning.person_id}`, warning),
                );
                // a status per grade sent
                const invalidStatuses = result.filter((status) => status.status === "invalid");
                invalidStatuses.forEach((status) => reasons.add(status.message.replace(/^Grade \S+: /, "")));
                rejected += invalidStatuses.length;
                saved += payload.length - invalidStatuses.length;
            }
            await load(true);
            setFormulaWarnings([...warnings.values()]);
            if (recalcSince) setRecalc({ since: recalcSince, personIds: [...recalcPeople] });
            setSavedMessage(
                rejected > 0
                    ? `Se guardaron ${saved} calificaciones; ${rejected} no se aceptaron: ${[...reasons].join("; ")}`
                    : "Calificaciones guardadas",
            );
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar las calificaciones"));
        } finally {
            setSaving(false);
        }
    };

    // Grade `node` directly: deletes the term's grades of everything below it.
    const captureDirectly = async (node: SheetNode) => {
        const deleted = await deleteSubGrades({
            schoolId: getOrgConfig().schoolId,
            courseId: node.course.course_id,
            termId,
            mode,
        });
        setDirectOverrides((prev) => new Set(prev).add(node.course.course_id));
        await load(true);
        setSavedMessage(
            deleted > 0
                ? `Se eliminaron ${deleted} calificaciones de los sub-cursos; ya puedes capturar ${node.course.name} directamente`
                : `Ya puedes capturar ${node.course.name} directamente`,
        );
    };

    // The reverse: deletes the term's grades of `node`, so it is calculated
    // again from its sub-courses (whose grades were deleted, so they start empty).
    const restoreCalculation = async (node: SheetNode) => {
        const deleted = await deleteOwnGrades({
            schoolId: getOrgConfig().schoolId,
            courseId: node.course.course_id,
            termId,
            mode,
        });
        setDirectOverrides((prev) => {
            const next = new Set(prev);
            next.delete(node.course.course_id);
            return next;
        });
        await load(true);
        setSavedMessage(
            `${node.course.name} vuelve a calcularse de sus sub-cursos` +
                (deleted > 0 ? ` (se eliminaron ${deleted} calificaciones capturadas directamente)` : ""),
        );
    };

    // The saved mark doesn't count (a special mark EXCLUDE, or every course
    // below it does), while it isn't changed.
    const isExcluded = useCallback(
        (courseId: string, personId: string) =>
            !!grades.get(gradeKey(courseId, personId))?.mark_excluded &&
            edits.get(gradeKey(courseId, personId))?.mark === undefined,
        [grades, edits],
    );

    // Students of the sheet with a grade in the course (for the tree's progress).
    const progressOf = useCallback(
        (node: SheetNode) =>
            students.filter((student) => {
                const values = original(node.course.course_id, student.person_id);
                return ATTRIBUTE_KEYS.some((attribute) => values[attribute]);
            }).length,
        [students, original],
    );

    return {
        sheet,
        tree,
        students,
        current,
        path,
        navigate: setCurrentId,
        bounds, // of the current course
        formatOf,
        isExcluded,
        modeOf,
        ignoredBy,
        valueOf,
        isChanged,
        setValue,
        dirtyCount: dirtyKeys.length,
        dirtyCourses,
        errorCount,
        discardChanges,
        applyFile,
        handleSave,
        captureDirectly,
        restoreCalculation,
        progressOf,
        loading,
        saving,
        error,
        saveError,
        savedMessage,
        formulaWarnings,
        // the calculated terms are still being calculated by the API
        recalculating: recalc !== null,
        recalcFailures,
        dismissRecalcFailures: () => setRecalcFailures([]),
        dismissFormulaWarnings: () => setFormulaWarnings([]),
        // A success message from an action outside the hook (e.g. sub-courses).
        showMessage: setSavedMessage,
        reload: () => load(true),
    };
};

export type GradeCapture = ReturnType<typeof useGradeCapture>;
