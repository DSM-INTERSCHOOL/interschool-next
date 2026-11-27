import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CourseRead } from "@/interfaces/ICourse";
import { CurriculumRead } from "@/interfaces/ICurriculum";
import { GradeAttributeKey } from "@/interfaces/ICurriculumSubject";
import { GradeCreate, GradeRead } from "@/interfaces/IGrade";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getCurriculum } from "@/services/curriculum.service";
import { deleteGrade, getCourseGrades, saveGrades } from "@/services/grade.service";

import { DEFAULT_COLUMNS, GRADE_COLUMNS } from "../constants";

type Values = Record<GradeAttributeKey, string>;

export interface SheetRow {
    personId: string;
    personName: string;
    gradeId: string | null;
    values: Values;
    original: Values;
    // Result of the last save for this student, when the API rejected it.
    saveMessage: string | null;
}

export type CellIssue = { level: "error" | "warning"; message: string } | null;

export interface GradeBounds {
    min: number;
    passing: number;
    max: number;
}

const ATTRIBUTE_KEYS = GRADE_COLUMNS.map(({ key }) => key);

const toValues = (grade: GradeRead): Values =>
    Object.fromEntries(ATTRIBUTE_KEYS.map((key) => [key, grade[key] ?? ""])) as Values;

const toRows = (grades: GradeRead[]): SheetRow[] =>
    grades.map((grade) => ({
        personId: grade.person_id,
        personName: grade.person_name,
        gradeId: grade.grade_id,
        values: toValues(grade),
        original: toValues(grade),
        saveMessage: grade.status === "invalid" ? (grade.message ?? "No se guardó") : null,
    }));

const isDirty = (row: SheetRow) => ATTRIBUTE_KEYS.some((key) => row.values[key].trim() !== row.original[key]);
const isEmpty = (row: SheetRow) => ATTRIBUTE_KEYS.every((key) => !row.values[key].trim());

const isNumber = (value: string) => value.trim() !== "" && !Number.isNaN(Number(value));

// Mark: within the curriculum's range. Absences: a whole number >= 0.
export const checkCell = (key: GradeAttributeKey, raw: string, bounds: GradeBounds | null): CellIssue => {
    const value = raw.trim();
    if (!value) return null;
    if (key === "mark" && bounds) {
        if (!isNumber(value)) return { level: "warning", message: "No es un número" };
        const mark = Number(value);
        if (mark < bounds.min || mark > bounds.max)
            return { level: "error", message: `Debe estar entre ${bounds.min} y ${bounds.max}` };
    }
    if (key === "absence" && !/^\d+$/.test(value)) return { level: "error", message: "Debe ser un entero ≥ 0" };
    return null;
};

export const useGradeSheet = (course: CourseRead | null, termId: string) => {
    const [rows, setRows] = useState<SheetRow[]>([]);
    const [curriculum, setCurriculum] = useState<CurriculumRead | null>(null);
    const [showAllColumns, setShowAllColumns] = useState(false);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [savedMessage, setSavedMessage] = useState<string | null>(null);
    const requestSeq = useRef(0);

    const courseId = course?.course_id ?? "";
    const academicYearId = course?.academic_year_id ?? "";
    const curriculumId = course?.curriculum_id != null ? String(course.curriculum_id) : "";

    const load = useCallback(async () => {
        const seq = ++requestSeq.current;
        setRows([]);
        setSaveError(null);
        setSavedMessage(null);
        if (!courseId || !termId) return;
        try {
            setLoading(true);
            setError(null);
            const { schoolId } = getOrgConfig();
            const grades = await getCourseGrades({ schoolId, academicYearId, courseId, termId });
            if (seq !== requestSeq.current) return;
            setRows(toRows(grades));
        } catch (err) {
            if (seq !== requestSeq.current) return;
            setError(getApiErrorMessage(err, "Error al cargar las calificaciones"));
        } finally {
            if (seq === requestSeq.current) setLoading(false);
        }
    }, [courseId, academicYearId, termId]);

    useEffect(() => {
        load();
    }, [load]);

    // The curriculum gives the valid range and the passing mark.
    useEffect(() => {
        setCurriculum(null);
        if (!curriculumId) return;
        let cancelled = false;
        const { schoolId } = getOrgConfig();
        getCurriculum({ schoolId, curriculumId })
            .then((data) => !cancelled && setCurriculum(data))
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [curriculumId]);

    const bounds = useMemo<GradeBounds | null>(
        () =>
            curriculum && curriculum.max_grade > curriculum.min_grade
                ? { min: curriculum.min_grade, passing: curriculum.min_passed_grade, max: curriculum.max_grade }
                : null,
        [curriculum],
    );

    // Extra columns show up when asked for or when some student has data in them.
    const columns = useMemo(
        () =>
            GRADE_COLUMNS.filter(
                ({ key }) =>
                    showAllColumns ||
                    DEFAULT_COLUMNS.includes(key) ||
                    rows.some((row) => row.values[key] || row.original[key]),
            ),
        [rows, showAllColumns],
    );

    const updateCell = (personId: string, key: GradeAttributeKey, value: string) => {
        setSavedMessage(null);
        setRows((prev) =>
            prev.map((row) => (row.personId === personId ? { ...row, values: { ...row.values, [key]: value } } : row)),
        );
    };

    const discardChanges = () => setRows((prev) => prev.map((row) => ({ ...row, values: { ...row.original } })));

    const dirtyRows = rows.filter(isDirty);
    const errorCount = dirtyRows.reduce(
        (count, row) =>
            count + ATTRIBUTE_KEYS.filter((key) => checkCell(key, row.values[key], bounds)?.level === "error").length,
        0,
    );

    const handleSave = async () => {
        if (!course || !termId || dirtyRows.length === 0) return;
        if (errorCount > 0) {
            setSaveError("Corrige las calificaciones marcadas en rojo antes de guardar");
            return;
        }
        try {
            setSaving(true);
            setSaveError(null);
            setSavedMessage(null);
            const { schoolId } = getOrgConfig();
            // A cleared row means removing the student's grade for the term.
            const toDelete = dirtyRows.filter((row) => isEmpty(row) && row.gradeId);
            const toSave = dirtyRows.filter((row) => !isEmpty(row));

            await Promise.all(toDelete.map((row) => deleteGrade({ schoolId, gradeId: row.gradeId! })));

            let saved: GradeRead[] | null = null;
            if (toSave.length > 0) {
                const payload: GradeCreate[] = toSave.map((row) => ({
                    school_id: String(schoolId),
                    academic_year_id: course.academic_year_id,
                    group_id: course.group_id,
                    subject_id: course.subject_id,
                    term_id: termId,
                    person_id: row.personId,
                    course_id: course.course_id,
                    ...(Object.fromEntries(
                        ATTRIBUTE_KEYS.map((key) => [key, row.values[key].trim() || null]),
                    ) as Record<GradeAttributeKey, string | null>),
                }));
                saved = await saveGrades({ schoolId, grades: payload });
            }

            if (saved) {
                const rejected = saved.filter((grade) => grade.status === "invalid").length;
                setRows(toRows(saved));
                setSavedMessage(
                    rejected > 0
                        ? `Se guardaron ${toSave.length - rejected} de ${toSave.length} alumnos`
                        : "Calificaciones guardadas",
                );
            } else {
                await load();
                setSavedMessage("Calificaciones guardadas");
            }
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar las calificaciones"));
        } finally {
            setSaving(false);
        }
    };

    return {
        rows,
        columns,
        showAllColumns,
        setShowAllColumns,
        bounds,
        dirtyCount: dirtyRows.length,
        errorCount,
        isDirty,
        updateCell,
        discardChanges,
        handleSave,
        loading,
        saving,
        error,
        saveError,
        savedMessage,
        reload: load,
    };
};
