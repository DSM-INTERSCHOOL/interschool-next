import { useEffect, useMemo, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { CurriculumRead } from "@/interfaces/ICurriculum";
import { CurriculumSubjectFields, CurriculumSubjectRead } from "@/interfaces/ICurriculumSubject";
import { SubjectRead } from "@/interfaces/ISubject";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getCurriculum } from "@/services/curriculum.service";
import {
    createCurriculumSubject,
    getAllCurriculumSubjects,
    getCurriculumSubject,
    updateCurriculumSubject,
} from "@/services/curriculumSubject.service";
import { getSubjects } from "@/services/subject.service";
import { useAuthStore } from "@/store/useAuthStore";

import { curriculumPath } from "../constants";

export interface CurriculumSubjectFormData {
    subject_id: string;
    subject_name: string;
    label: string;
    program_year_id: string;
    curriculum_subject_type: string;
    curriculum_subject_area: string;
    sequence: string;
    credits: string;
    total_hours: string;
    aggregation_type: string;
    in_aggregation: boolean;
    is_root: boolean;
    recovery_mode: string;
    curriculum_subject_mode: string;
    certificate_subject_id: string;
    certificate_subject_type_id: string;
    official_id: string;
    official_name: string;
    academy_id: string;
    department_id: string;
    category_id: string;
    faculty_id: string;
}

const EMPTY_FORM: CurriculumSubjectFormData = {
    subject_id: "",
    subject_name: "",
    label: "",
    program_year_id: "",
    curriculum_subject_type: "MATERIA",
    curriculum_subject_area: "CURRICULAR",
    sequence: "1",
    credits: "0",
    total_hours: "",
    aggregation_type: "PROMEDIO",
    in_aggregation: true,
    is_root: true,
    recovery_mode: "",
    curriculum_subject_mode: "",
    certificate_subject_id: "",
    certificate_subject_type_id: "",
    official_id: "",
    official_name: "",
    academy_id: "",
    department_id: "",
    category_id: "",
    faculty_id: "",
};

// The curriculum subject takes the catalog subject's type.
const fromSubjectType = (type?: string | null) => type || "MATERIA";

const str = (value?: string | number | null) => (value === null || value === undefined ? "" : String(value));
const orNull = (value: string) => value.trim() || null;

const toForm = (node: CurriculumSubjectRead): CurriculumSubjectFormData => ({
    subject_id: node.subject_id,
    subject_name: str(node.subject_name),
    label: str(node.label),
    program_year_id: str(node.program_year_id),
    curriculum_subject_type: str(node.curriculum_subject_type),
    curriculum_subject_area: str(node.curriculum_subject_area),
    sequence: str(node.sequence),
    credits: str(node.credits),
    total_hours: str(node.total_hours),
    aggregation_type: str(node.aggregation_type),
    in_aggregation: node.in_aggregation ?? true,
    is_root: node.is_root ?? true,
    recovery_mode: str(node.recovery_mode),
    curriculum_subject_mode: str(node.curriculum_subject_mode),
    certificate_subject_id: str(node.certificate_subject_id),
    certificate_subject_type_id: str(node.certificate_subject_type_id),
    official_id: str(node.official_id),
    official_name: str(node.official_name),
    academy_id: str(node.academy_id),
    department_id: str(node.department_id),
    category_id: str(node.category_id),
    faculty_id: str(node.faculty_id),
});

export const useCurriculumSubjectForm = (curriculumId: string, subjectId?: string) => {
    const router = useRouter();
    const personId = useAuthStore((state) => state.personId);

    const [formData, setFormData] = useState<CurriculumSubjectFormData>(EMPTY_FORM);
    const [curriculum, setCurriculum] = useState<CurriculumRead | null>(null);
    const [catalogSubjects, setCatalogSubjects] = useState<SubjectRead[]>([]);
    const [takenIds, setTakenIds] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        const load = async () => {
            try {
                setLoading(true);
                const { schoolId } = getOrgConfig();
                const curriculumData = await getCurriculum({ schoolId, curriculumId });
                setCurriculum(curriculumData);
                if (subjectId) {
                    const node = await getCurriculumSubject({ schoolId, curriculumId, subjectId });
                    setFormData(toForm(node));
                } else {
                    // Only subjects of the curriculum's stage that aren't in it yet.
                    const [catalog, existing] = await Promise.all([
                        getSubjects({
                            schoolId,
                            page: 1,
                            perPage: 2000,
                            academicStageId: curriculumData.academic_stage_id,
                        }),
                        getAllCurriculumSubjects({ schoolId, curriculumId }),
                    ]);
                    setCatalogSubjects(catalog.data.sort((a, b) => a.subject_id.localeCompare(b.subject_id)));
                    setTakenIds(new Set(existing.map((node) => node.subject_id)));
                }
            } catch (err) {
                setError(getApiErrorMessage(err, "Error al cargar la materia del plan"));
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [curriculumId, subjectId]);

    const subjectOptions = useMemo(
        () =>
            catalogSubjects
                .filter((subject) => !takenIds.has(subject.subject_id))
                .map((subject) => ({
                    value: subject.subject_id,
                    label: `${subject.subject_id} — ${subject.subject_name}`,
                })),
        [catalogSubjects, takenIds],
    );

    const updateFormField = <K extends keyof CurriculumSubjectFormData>(
        field: K,
        value: CurriculumSubjectFormData[K],
    ) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
    };

    // Picking a catalog subject copies its name, type and classification.
    const selectSubject = (id: string) => {
        const subject = catalogSubjects.find((item) => item.subject_id === id);
        setFormData((prev) => ({
            ...prev,
            subject_id: id,
            subject_name: subject?.subject_name ?? "",
            label: subject?.label ?? "",
            curriculum_subject_type: subject ? fromSubjectType(subject.subject_type) : prev.curriculum_subject_type,
            official_id: prev.official_id || id,
            academy_id: subject?.academy_id ?? "",
            department_id: subject?.department_id ?? "",
            category_id: subject?.category_id ?? "",
            faculty_id: subject?.faculty_id ?? "",
        }));
    };

    const validate = (): string | null => {
        if (!subjectId && !formData.subject_id) return "Selecciona una materia";
        if (!formData.subject_name.trim()) return "El nombre es requerido";
        if (!formData.program_year_id.trim()) return "El grado es requerido";
        if (!formData.curriculum_subject_type) return "El tipo es requerido";
        if (!formData.curriculum_subject_area) return "El área es requerida";
        if (!formData.aggregation_type) return "El tipo de agregación es requerido";
        if (!Number.isInteger(Number(formData.sequence)) || formData.sequence.trim() === "")
            return "La secuencia debe ser un número entero";
        if (formData.credits.trim() === "" || Number.isNaN(Number(formData.credits)))
            return "Los créditos deben ser un número";
        if (formData.total_hours.trim() && !Number.isInteger(Number(formData.total_hours)))
            return "Las horas totales deben ser un número entero";
        return null;
    };

    const handleSave = async () => {
        try {
            setSaveLoading(true);
            setSaveError(null);
            const validationError = validate();
            if (validationError) {
                setSaveError(validationError);
                return;
            }
            const { schoolId } = getOrgConfig();
            const userId = personId ? String(personId) : undefined;
            const fields: CurriculumSubjectFields = {
                program_year_id: formData.program_year_id.trim(),
                curriculum_subject_type: formData.curriculum_subject_type,
                curriculum_subject_area: formData.curriculum_subject_area,
                subject_name: formData.subject_name.trim(),
                label: orNull(formData.label),
                academy_id: orNull(formData.academy_id),
                department_id: orNull(formData.department_id),
                category_id: orNull(formData.category_id),
                faculty_id: orNull(formData.faculty_id),
                sequence: Number(formData.sequence),
                credits: Number(formData.credits),
                total_hours: formData.total_hours.trim() ? Number(formData.total_hours) : null,
                aggregation_type: formData.aggregation_type,
                in_aggregation: formData.in_aggregation,
                recovery_mode: orNull(formData.recovery_mode),
                curriculum_subject_mode: orNull(formData.curriculum_subject_mode),
                certificate_subject_id: orNull(formData.certificate_subject_id),
                certificate_subject_type_id: orNull(formData.certificate_subject_type_id),
                official_id: orNull(formData.official_id),
                official_name: orNull(formData.official_name),
                is_root: formData.is_root,
            };
            if (subjectId) {
                await updateCurriculumSubject({
                    schoolId,
                    curriculumId,
                    subjectId,
                    dto: { ...fields, modified_by: userId },
                });
            } else {
                await createCurriculumSubject({
                    schoolId,
                    curriculumId,
                    dto: {
                        ...fields,
                        school_id: String(schoolId),
                        curriculum_id: curriculumId,
                        subject_id: formData.subject_id,
                        created_by: userId,
                        modified_by: userId,
                    },
                });
            }
            router.push(curriculumPath(curriculumId));
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar la materia del plan"));
        } finally {
            setSaveLoading(false);
        }
    };

    return {
        formData,
        updateFormField,
        selectSubject,
        subjectOptions,
        curriculum,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
        backPath: curriculumPath(curriculumId),
    };
};
