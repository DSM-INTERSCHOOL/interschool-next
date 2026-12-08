import { useEffect, useMemo, useState } from "react";

import { TermOption } from "@/interfaces/ICourse";
import { SheetCourse } from "@/interfaces/IGrade";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getTermOptions } from "@/services/course.service";
import { getTeachingCourses } from "@/services/grade.service";

import { SelectOption } from "../../hooks/useAcademicOptions";

export interface TeacherSelection {
    academicYearId: string;
    courseId: string;
    termId: string;
}

const naturalCompare = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });

// The selection of the teacher's capture: only the courses where the
// signed-in person is a teacher (the top ones; their sub-courses are
// reached through the tree), then a term of the course's stage.
export const useTeacherCourses = (personId: string | null) => {
    const [courses, setCourses] = useState<SheetCourse[]>([]);
    const [terms, setTerms] = useState<TermOption[]>([]);
    const [selection, setSelection] = useState<TeacherSelection>({ academicYearId: "", courseId: "", termId: "" });
    const [loading, setLoading] = useState(true);
    const [termsLoading, setTermsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!personId) {
            setLoading(false);
            return;
        }
        let cancelled = false;
        setLoading(true);
        getTeachingCourses({ schoolId: getOrgConfig().schoolId, personId })
            .then((data) => {
                if (cancelled) return;
                setCourses(data);
                // Start on the most recent year.
                const latest = [...new Set(data.map((course) => course.academic_year_id))].sort().reverse()[0];
                setSelection((prev) => ({ ...prev, academicYearId: prev.academicYearId || latest || "" }));
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar tus materias")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [personId]);

    const yearOptions = useMemo<SelectOption[]>(
        () =>
            [...new Set(courses.map((course) => course.academic_year_id))]
                .sort()
                .reverse()
                .map((year) => ({ value: year, label: year })),
        [courses],
    );

    const yearCourses = useMemo(
        () =>
            courses
                .filter((course) => course.academic_year_id === selection.academicYearId)
                .sort(
                    (a, b) =>
                        naturalCompare(a.group_id, b.group_id) ||
                        (a.position ?? 0) - (b.position ?? 0) ||
                        naturalCompare(a.name, b.name),
                ),
        [courses, selection.academicYearId],
    );

    const courseOptions = useMemo<SelectOption[]>(
        () =>
            yearCourses.map((course) => ({
                value: course.course_id,
                label: `${course.group_id} · ${course.name} (${course.subject_id})`,
            })),
        [yearCourses],
    );

    const course = yearCourses.find((c) => c.course_id === selection.courseId) ?? null;
    const stageId = course?.academic_stage_id ?? "";
    // (the group's campus may have terms of its own)
    const groupId = course?.group_id ?? "";

    useEffect(() => {
        setTerms([]);
        if (!selection.academicYearId || !stageId) return;
        let cancelled = false;
        setTermsLoading(true);
        getTermOptions({
            schoolId: getOrgConfig().schoolId,
            academicYearId: selection.academicYearId,
            academicStageId: stageId,
            groupId,
        })
            .then((data) => !cancelled && setTerms(data))
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar los periodos")))
            .finally(() => !cancelled && setTermsLoading(false));
        return () => {
            cancelled = true;
        };
    }, [selection.academicYearId, stageId, groupId]);

    const termOptions = useMemo<SelectOption[]>(
        () =>
            [...terms]
                .sort((a, b) => naturalCompare(a.term_id, b.term_id))
                .map((term) => ({ value: term.term_id, label: term.description || term.term_id })),
        [terms],
    );

    // Changing the year clears the course; changing the course, the term
    // (another course may belong to another stage).
    const setField = (field: keyof TeacherSelection, value: string) =>
        setSelection((prev) => ({
            ...prev,
            [field]: value,
            ...(field === "academicYearId" ? { courseId: "", termId: "" } : {}),
            ...(field === "courseId" ? { termId: "" } : {}),
        }));

    return {
        selection,
        setField,
        yearOptions,
        courseOptions,
        termOptions,
        course,
        term: terms.find((t) => t.term_id === selection.termId) ?? null,
        hasCourses: courses.length > 0,
        loading,
        termsLoading,
        error,
    };
};
