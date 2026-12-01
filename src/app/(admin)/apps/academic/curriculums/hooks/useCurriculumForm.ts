import { useEffect, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { CurriculumRead, CurriculumUpdate } from "@/interfaces/ICurriculum";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { createCurriculum, getCurriculum, updateCurriculum } from "@/services/curriculum.service";
import { useAuthStore } from "@/store/useAuthStore";

import { CURRICULUMS_PATH, curriculumPath } from "../constants";

export interface CurriculumFormData {
    curriculum_id: string;
    curriculum_name: string;
    academic_stage_id: string;
    academic_program_id: string;
    academic_modality_id: string;
    status: string;
    effective_date: string;
    official_code: string;
    official_date: string;
    official_number_key: string;
    official_certificate_code: string;
    official_program_id: string;
    required_credits: string;
    elective_credits: string;
    required_subjects: string;
    elective_subjects: string;
}

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY_FORM: CurriculumFormData = {
    curriculum_id: "",
    curriculum_name: "",
    academic_stage_id: "",
    academic_program_id: "",
    academic_modality_id: "",
    status: "ACTIVO",
    effective_date: today(),
    official_code: "",
    official_date: "",
    official_number_key: "",
    official_certificate_code: "",
    official_program_id: "",
    required_credits: "",
    elective_credits: "",
    required_subjects: "",
    elective_subjects: "",
};

const str = (value?: string | number | null) => (value === null || value === undefined ? "" : String(value));
const orNull = (value: string) => value.trim() || null;
const numOrNull = (value: string) => (value.trim() === "" ? null : Number(value));

const toForm = (curriculum: CurriculumRead): CurriculumFormData => ({
    curriculum_id: curriculum.curriculum_id,
    curriculum_name: str(curriculum.curriculum_name),
    academic_stage_id: str(curriculum.academic_stage_id),
    academic_program_id: str(curriculum.academic_program_id),
    academic_modality_id: str(curriculum.academic_modality_id),
    status: str(curriculum.status),
    effective_date: str(curriculum.effective_date).slice(0, 10),
    official_code: str(curriculum.official_code),
    official_date: str(curriculum.official_date),
    official_number_key: str(curriculum.official_number_key),
    official_certificate_code: str(curriculum.official_certificate_code),
    official_program_id: str(curriculum.official_program_id),
    required_credits: str(curriculum.required_credits),
    elective_credits: str(curriculum.elective_credits),
    required_subjects: str(curriculum.required_subjects),
    elective_subjects: str(curriculum.elective_subjects),
});

// [field, label for messages, required, integer]
const NUMBER_FIELDS: [keyof CurriculumFormData, string, boolean, boolean][] = [
    ["required_credits", "Los créditos obligatorios", false, false],
    ["elective_credits", "Los créditos optativos", false, false],
    ["required_subjects", "Las materias obligatorias", false, true],
    ["elective_subjects", "Las materias optativas", false, true],
];

export const useCurriculumForm = (curriculumId?: string) => {
    const router = useRouter();
    const personId = useAuthStore((state) => state.personId);

    const [formData, setFormData] = useState<CurriculumFormData>(EMPTY_FORM);
    const [original, setOriginal] = useState<CurriculumRead | null>(null);
    const [loading, setLoading] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (!curriculumId) return;
        const load = async () => {
            try {
                setLoading(true);
                const { schoolId } = getOrgConfig();
                const curriculum = await getCurriculum({ schoolId, curriculumId });
                setOriginal(curriculum);
                setFormData(toForm(curriculum));
            } catch (err) {
                setError(getApiErrorMessage(err, "Error al cargar el plan de estudios"));
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [curriculumId]);

    const updateFormField = <K extends keyof CurriculumFormData>(field: K, value: CurriculumFormData[K]) => {
        setFormData((prev) => {
            const next = { ...prev, [field]: value };
            // Program and modality depend on the stage / program above them.
            if (field === "academic_stage_id") {
                next.academic_program_id = "";
                next.academic_modality_id = "";
            }
            if (field === "academic_program_id") next.academic_modality_id = "";
            return next;
        });
    };

    const validate = (): string | null => {
        if (!curriculumId && !formData.curriculum_id.trim()) return "La clave del plan de estudios es requerida";
        if (!formData.curriculum_name.trim()) return "El nombre es requerido";
        if (!formData.academic_stage_id) return "El nivel académico es requerido";
        if (!formData.effective_date) return "La fecha de vigencia es requerida";
        for (const [key, label, required, integer] of NUMBER_FIELDS) {
            const value = formData[key].trim();
            if (!value) {
                if (required) return `${label}: campo requerido`;
                continue;
            }
            const number = Number(value);
            if (Number.isNaN(number) || number < 0) return `${label}: debe ser un número positivo`;
            if (integer && !Number.isInteger(number)) return `${label}: debe ser un número entero`;
        }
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
            const fields: CurriculumUpdate = {
                school_id: String(schoolId),
                curriculum_name: formData.curriculum_name.trim(),
                academic_stage_id: formData.academic_stage_id,
                academic_program_id: orNull(formData.academic_program_id),
                academic_modality_id: orNull(formData.academic_modality_id),
                status: orNull(formData.status),
                effective_date: formData.effective_date,
                official_code: orNull(formData.official_code),
                official_date: orNull(formData.official_date),
                official_number_key: orNull(formData.official_number_key),
                official_certificate_code: orNull(formData.official_certificate_code),
                official_program_id: orNull(formData.official_program_id),
                required_credits: numOrNull(formData.required_credits),
                elective_credits: numOrNull(formData.elective_credits),
                required_subjects: numOrNull(formData.required_subjects),
                elective_subjects: numOrNull(formData.elective_subjects),
                // The scale is the grade configs'; an older curriculum keeps
                // its own (PATCH overwrites every field).
                min_grade: original?.min_grade ?? null,
                max_grade: original?.max_grade ?? null,
                min_passed_grade: original?.min_passed_grade ?? null,
            };

            if (curriculumId) {
                // PATCH overwrites every field, so keep the original author.
                await updateCurriculum({
                    schoolId,
                    curriculumId,
                    dto: { ...fields, created_by: original?.created_by ?? null, modified_by: userId ?? null },
                });
                router.push(curriculumPath(curriculumId));
            } else {
                const created = await createCurriculum({
                    schoolId,
                    dto: {
                        ...fields,
                        curriculum_id: formData.curriculum_id.trim(),
                        created_by: userId ?? null,
                        modified_by: userId ?? null,
                    },
                });
                router.push(curriculumPath(created.curriculum_id));
            }
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar el plan de estudios"));
        } finally {
            setSaveLoading(false);
        }
    };

    return {
        formData,
        updateFormField,
        original,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
        cancelPath: curriculumId ? curriculumPath(curriculumId) : CURRICULUMS_PATH,
    };
};
