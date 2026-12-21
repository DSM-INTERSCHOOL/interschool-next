import { useEffect, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { SubjectUpdate } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getVigentAcademicYears } from "@/services/academic-year.service";
import { createSubject, getSubject, getSubjectDependents, updateSubject } from "@/services/subject.service";
import { useAuthStore } from "@/store/useAuthStore";

export interface SubjectFormData {
    subject_id: string;
    subject_name: string;
    label: string;
    subject_type: string;
    academic_stage_id: string;
    academy_id: string;
    department_id: string;
    category_id: string;
    faculty_id: string;
}

const EMPTY_FORM: SubjectFormData = {
    subject_id: "",
    subject_name: "",
    label: "",
    subject_type: "MATERIA",
    academic_stage_id: "",
    academy_id: "",
    department_id: "",
    category_id: "",
    faculty_id: "",
};

const LIST_PATH = "/apps/academic/subjects";

// The classification its group subjects and curriculum subjects take from it.
const CLASSIFICATION_FIELDS = ["faculty_id", "academy_id", "department_id", "category_id"] as const;

// Asked before saving a classification change: to which current years'
// group subjects it goes, and whether to the plans too.
export interface PropagationChoice {
    years: { key: string; label: string; count: number }[];
    curriculumSubjects: number;
}

// Empty selects/inputs are sent as undefined so optional fields stay unset.
const orUndefined = (value: string) => value.trim() || undefined;

export const useSubjectForm = (subjectId?: string) => {
    const router = useRouter();
    const personId = useAuthStore((state) => state.personId);

    const [formData, setFormData] = useState<SubjectFormData>(EMPTY_FORM);
    // as loaded: what changed is compared against it
    const [original, setOriginal] = useState<SubjectFormData>(EMPTY_FORM);
    const [propagation, setPropagation] = useState<PropagationChoice | null>(null);
    const [loading, setLoading] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (!subjectId) return;
        const load = async () => {
            try {
                setLoading(true);
                const { schoolId } = getOrgConfig();
                const subject = await getSubject({ schoolId, subjectId });
                const loaded = {
                    subject_id: subject.subject_id,
                    subject_name: subject.subject_name ?? "",
                    label: subject.label ?? "",
                    subject_type: subject.subject_type ?? "",
                    academic_stage_id: subject.academic_stage_id ?? "",
                    academy_id: subject.academy_id ?? "",
                    department_id: subject.department_id ?? "",
                    category_id: subject.category_id ?? "",
                    faculty_id: subject.faculty_id ?? "",
                };
                setFormData(loaded);
                setOriginal(loaded);
            } catch (err) {
                setError(getApiErrorMessage(err, "Error al cargar la materia"));
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [subjectId]);

    const updateFormField = <K extends keyof SubjectFormData>(field: K, value: SubjectFormData[K]) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
    };

    const validate = (): boolean => {
        if (!subjectId && !formData.subject_id.trim()) {
            setSaveError("La clave de la materia es requerida");
            return false;
        }
        if (!formData.subject_name.trim()) {
            setSaveError("El nombre es requerido");
            return false;
        }
        if (!formData.subject_type) {
            setSaveError("El tipo de materia es requerido");
            return false;
        }
        if (!subjectId && !formData.academic_stage_id) {
            setSaveError("El nivel académico es requerido");
            return false;
        }
        return true;
    };

    // Saving an edit whose classification changed is confirmed first, saying
    // which group subjects (of the current years) and curriculum subjects
    // took the old one and can take the new one.
    const handleSave = async () => {
        if (!subjectId) return save();
        setSaveError(null);
        if (!validate()) return;
        const changed = CLASSIFICATION_FIELDS.filter((name) => formData[name].trim() !== original[name].trim());
        if (changed.length === 0) return save();
        try {
            setSaveLoading(true);
            const { schoolId } = getOrgConfig();
            const [years, dependents] = await Promise.all([
                getVigentAcademicYears(),
                getSubjectDependents({ schoolId, subjectId, fields: [...changed] }),
            ]);
            const current = [...years]
                .sort((a, b) => a.official_start_date.localeCompare(b.official_start_date))
                .map((year) => ({
                    key: year.academic_year_key,
                    label:
                        year.description && year.description !== year.academic_year_key
                            ? `${year.academic_year_key} (${year.description})`
                            : year.academic_year_key,
                    count: dependents.courses_by_year[year.academic_year_key] ?? 0,
                }));
            setPropagation({ years: current, curriculumSubjects: dependents.curriculum_subjects });
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al revisar las materias de grupo de la materia"));
        } finally {
            setSaveLoading(false);
        }
    };

    // `years`: whose group subjects take the change; `curricula`: the plans too.
    const save = async (years: string[] = [], curricula = false) => {
        try {
            setPropagation(null);
            setSaveLoading(true);
            setSaveError(null);
            if (!validate()) return;

            const { schoolId } = getOrgConfig();
            const userId = personId ? String(personId) : undefined;
            if (subjectId) {
                // null (not undefined) so a cleared select actually clears the field.
                const dto: SubjectUpdate = {
                    subject_name: formData.subject_name.trim(),
                    subject_type: formData.subject_type,
                    label: orUndefined(formData.label) ?? null,
                    academy_id: orUndefined(formData.academy_id) ?? null,
                    department_id: orUndefined(formData.department_id) ?? null,
                    category_id: orUndefined(formData.category_id) ?? null,
                    faculty_id: orUndefined(formData.faculty_id) ?? null,
                    modified_by: userId,
                };
                await updateSubject({
                    schoolId,
                    subjectId,
                    dto,
                    propagateYears: years,
                    propagateCurricula: curricula,
                });
            } else {
                await createSubject({
                    schoolId,
                    dto: {
                        school_id: String(schoolId),
                        subject_id: formData.subject_id.trim(),
                        subject_name: formData.subject_name.trim(),
                        subject_type: formData.subject_type,
                        academic_stage_id: formData.academic_stage_id,
                        label: orUndefined(formData.label),
                        academy_id: orUndefined(formData.academy_id),
                        department_id: orUndefined(formData.department_id),
                        category_id: orUndefined(formData.category_id),
                        faculty_id: orUndefined(formData.faculty_id),
                        created_by: userId,
                        modified_by: userId,
                    },
                });
            }
            router.push(LIST_PATH);
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar la materia"));
        } finally {
            setSaveLoading(false);
        }
    };

    return {
        formData,
        updateFormField,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
        propagation,
        confirmPropagation: save,
        cancelPropagation: () => setPropagation(null),
    };
};
