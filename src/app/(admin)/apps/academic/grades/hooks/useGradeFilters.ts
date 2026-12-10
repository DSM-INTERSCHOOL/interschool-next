import { useEffect, useMemo, useState } from "react";

import { CourseRead, TermOption } from "@/interfaces/ICourse";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getGroupCourses, getTermOptions } from "@/services/course.service";

import { SelectOption } from "../../hooks/useAcademicOptions";
import {
    EMPTY_NARROWING,
    GroupNarrowing,
    NARROWING_DEPENDENTS,
    useAcademicYearOptions,
    useCoreGroups,
    useGroupNarrowing,
} from "../../hooks/useCoreGroups";

export interface GradeSelection extends GroupNarrowing {
    academicYearId: string;
    academicStageId: string;
    groupId: string;
    courseId: string;
    termId: string;
}

const EMPTY: GradeSelection = {
    academicYearId: "",
    academicStageId: "",
    ...EMPTY_NARROWING,
    groupId: "",
    courseId: "",
    termId: "",
};

// Changing a filter clears the ones that depend on it.
const DEPENDENTS: Record<keyof GradeSelection, (keyof GradeSelection)[]> = {
    academicYearId: ["courseId", "termId"],
    academicStageId: ["programId", "modalityId", "programYearKey", "groupId", "courseId", "termId"],
    programId: [...NARROWING_DEPENDENTS.programId, "groupId", "courseId"],
    modalityId: [...NARROWING_DEPENDENTS.modalityId, "groupId", "courseId"],
    programYearKey: ["groupId", "courseId"],
    groupId: ["courseId"],
    courseId: [],
    termId: [],
};

const byPosition = (a: CourseRead, b: CourseRead) =>
    (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name, "es");

// Cascading filters of the grade capture screen. Academic years and groups
// come from the core API, courses and terms from course-graph; both sides
// use the same keys ("2023", "SE1A"). `campusFilter`: the screen's campus
// (see useCampusSelection), narrowing the groups.
export const useGradeFilters = (campusFilter?: string) => {
    const [selection, setSelection] = useState<GradeSelection>(EMPTY);
    const { years, defaultYear, error: yearsError } = useAcademicYearOptions();
    const coreGroups = useCoreGroups();
    const [courses, setCourses] = useState<CourseRead[]>([]);
    const [terms, setTerms] = useState<TermOption[]>([]);
    const [coursesLoading, setCoursesLoading] = useState(false);
    const [termsLoading, setTermsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const { academicYearId, academicStageId, groupId } = selection;
    const { programs, modalities, programYears, gradeAsk, groupOptions } = useGroupNarrowing(
        coreGroups,
        academicStageId,
        selection,
        campusFilter,
        (taken) => setSelection((prev) => ({ ...prev, ...taken })),
    );

    useEffect(() => {
        setCourses([]);
        if (!academicYearId || !groupId) return;
        let cancelled = false;
        const load = async () => {
            try {
                setCoursesLoading(true);
                const { schoolId } = getOrgConfig();
                const data = await getGroupCourses({ schoolId, academicYearId, groupId });
                if (!cancelled) setCourses(data);
            } catch (err) {
                if (!cancelled) setError(getApiErrorMessage(err, "Error al cargar las materias del grupo"));
            } finally {
                if (!cancelled) setCoursesLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [academicYearId, groupId]);

    useEffect(() => {
        setTerms([]);
        if (!academicYearId || !academicStageId || !groupId) return;
        let cancelled = false;
        const load = async () => {
            try {
                setTermsLoading(true);
                const { schoolId } = getOrgConfig();
                // the group's: its campus may have terms of its own
                const data = await getTermOptions({ schoolId, academicYearId, academicStageId, groupId });
                if (!cancelled) setTerms(data);
            } catch (err) {
                if (!cancelled) setError(getApiErrorMessage(err, "Error al cargar los periodos"));
            } finally {
                if (!cancelled) setTermsLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [academicYearId, academicStageId, groupId]);

    // Grades are captured on the root courses; sub-courses get theirs
    // through the parent's aggregation.
    const rootCourses = useMemo(() => courses.filter((course) => course.is_root).sort(byPosition), [courses]);

    const courseOptions = useMemo<SelectOption[]>(
        () =>
            rootCourses.map((course) => ({ value: course.course_id, label: `${course.name} (${course.subject_id})` })),
        [rootCourses],
    );

    const termOptions = useMemo<SelectOption[]>(
        () =>
            [...terms]
                .sort((a, b) => a.term_id.localeCompare(b.term_id, "es", { numeric: true }))
                .map((term) => ({ value: term.term_id, label: term.description || term.term_id })),
        [terms],
    );

    // start on the current year (see lib/academicYears)
    useEffect(() => {
        if (defaultYear)
            setSelection((prev) => (prev.academicYearId ? prev : { ...prev, academicYearId: defaultYear }));
    }, [defaultYear]);

    const setField = (field: keyof GradeSelection, value: string) =>
        setSelection((prev) => {
            const next = { ...prev, [field]: value };
            DEPENDENTS[field].forEach((dependent) => (next[dependent] = ""));
            return next;
        });

    const course = rootCourses.find((c) => c.course_id === selection.courseId) ?? null;
    const term = terms.find((t) => t.term_id === selection.termId) ?? null;

    return {
        selection,
        setField,
        years,
        programs,
        modalities,
        programYears,
        gradeAsk,
        groups: groupOptions,
        courseOptions,
        termOptions,
        coursesLoading,
        termsLoading,
        course,
        term,
        error: error ?? yearsError ?? coreGroups.error,
    };
};
