import { useEffect, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { TermFields, TermKey } from "@/interfaces/ITerm";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { createTerm, getTerm, updateTerm } from "@/services/term.service";
import { useAuthStore } from "@/store/useAuthStore";

import { fromDateTimeInput, termsListPath, toDateInput, toDateTimeInput } from "../constants";

// Times are kept in the inputs' formats ("YYYY-MM-DDTHH:MM", "YYYY-MM-DD").
export interface TermFormData {
    academic_year_id: string;
    academic_stage_id: string;
    term_id: string;
    description: string;
    academic_program_id: string;
    academic_modality_id: string;
    type: string;
    status: string;
    scope: string;
    is_final: boolean;
    opening_time: string;
    closing_time: string;
    publication_time: string;
    attendance_start_date: string;
    attendance_end_date: string;
    is_filtered: boolean;
    filter_condition: string;
    filter_formula: string;
}

const emptyForm = (year = "", stage = ""): TermFormData => ({
    academic_year_id: year,
    academic_stage_id: stage,
    term_id: "",
    description: "",
    academic_program_id: "",
    academic_modality_id: "",
    type: "ORDINARIO",
    status: "ABIERTO",
    scope: "PERIODO",
    is_final: false,
    opening_time: "",
    closing_time: "",
    publication_time: "",
    attendance_start_date: "",
    attendance_end_date: "",
    is_filtered: false,
    filter_condition: "",
    filter_formula: "",
});

// Changing a parent clears what depends on it.
const DEPENDENTS: Partial<Record<keyof TermFormData, (keyof TermFormData)[]>> = {
    academic_stage_id: ["academic_program_id", "academic_modality_id"],
    academic_program_id: ["academic_modality_id"],
};

const orNull = (value: string) => value.trim() || null;

// `termKey` set: edit that term; otherwise create (year/stage prefilled).
export const useTermForm = (termKey?: TermKey, initialYear?: string, initialStage?: string) => {
    const router = useRouter();
    const personId = useAuthStore((state) => state.personId);
    const isEdit = !!termKey;
    const { academicYearId, academicStageId, termId } = termKey ?? {};

    const [formData, setFormData] = useState<TermFormData>(() => emptyForm(initialYear, initialStage));
    const [loading, setLoading] = useState(isEdit);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (!academicYearId || !academicStageId || !termId) return;
        let cancelled = false;
        setLoading(true);
        getTerm({ schoolId: getOrgConfig().schoolId, academicYearId, academicStageId, termId })
            .then((term) => {
                if (cancelled) return;
                setFormData({
                    academic_year_id: term.academic_year_id,
                    academic_stage_id: term.academic_stage_id,
                    term_id: term.term_id,
                    description: term.description ?? "",
                    academic_program_id: term.academic_program_id ?? "",
                    academic_modality_id: term.academic_modality_id ?? "",
                    type: term.type ?? "",
                    status: term.status ?? "",
                    scope: term.scope ?? "",
                    is_final: !!term.is_final,
                    opening_time: toDateTimeInput(term.opening_time),
                    closing_time: toDateTimeInput(term.closing_time),
                    publication_time: toDateTimeInput(term.publication_time),
                    attendance_start_date: toDateInput(term.attendance_start_date),
                    attendance_end_date: toDateInput(term.attendance_end_date),
                    is_filtered: !!term.is_filtered,
                    filter_condition: term.filter_condition ?? "",
                    filter_formula: term.filter_formula ?? "",
                });
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar el periodo")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [academicYearId, academicStageId, termId]);

    const updateFormField = <K extends keyof TermFormData>(field: K, value: TermFormData[K]) =>
        setFormData((prev) => {
            const next = { ...prev, [field]: value };
            DEPENDENTS[field]?.forEach((dependent) => {
                (next[dependent] as string) = "";
            });
            return next;
        });

    const validate = (): string | null => {
        if (!isEdit) {
            if (!formData.academic_year_id) return "El ciclo escolar es requerido";
            if (!formData.academic_stage_id) return "El nivel académico es requerido";
            if (!formData.term_id.trim()) return "La clave del periodo es requerida";
        }
        if (!formData.description.trim()) return "La descripción es requerida";
        if (!formData.scope) return "El alcance es requerido";
        if (!formData.opening_time || !formData.closing_time || !formData.publication_time)
            return "Las fechas de apertura, cierre y publicación son requeridas";
        if (formData.closing_time < formData.opening_time)
            return "La fecha de cierre no puede ser anterior a la de apertura";
        if (
            formData.attendance_start_date &&
            formData.attendance_end_date &&
            formData.attendance_end_date < formData.attendance_start_date
        )
            return "El fin de asistencia no puede ser anterior al inicio";
        return null;
    };

    const handleSave = async () => {
        const problem = validate();
        setSaveError(problem);
        if (problem) return;
        try {
            setSaveLoading(true);
            const { schoolId } = getOrgConfig();
            const userId = personId ? String(personId) : null;
            const fields: TermFields = {
                description: formData.description.trim(),
                academic_program_id: orNull(formData.academic_program_id),
                academic_modality_id: orNull(formData.academic_modality_id),
                type: orNull(formData.type),
                status: orNull(formData.status),
                scope: formData.scope,
                is_final: formData.is_final,
                opening_time: fromDateTimeInput(formData.opening_time),
                closing_time: fromDateTimeInput(formData.closing_time),
                publication_time: fromDateTimeInput(formData.publication_time),
                attendance_start_date: orNull(formData.attendance_start_date),
                attendance_end_date: orNull(formData.attendance_end_date),
                is_filtered: formData.is_filtered,
                filter_condition: formData.is_filtered ? orNull(formData.filter_condition) : null,
                filter_formula: formData.is_filtered ? orNull(formData.filter_formula) : null,
                modified_by: userId,
            };
            if (termKey) {
                await updateTerm({ schoolId, ...termKey, dto: fields });
            } else {
                await createTerm({
                    schoolId,
                    dto: {
                        ...fields,
                        school_id: String(schoolId),
                        academic_year_id: formData.academic_year_id,
                        academic_stage_id: formData.academic_stage_id,
                        term_id: formData.term_id.trim(),
                        created_by: userId,
                    },
                });
            }
            router.push(termsListPath(formData.academic_year_id, formData.academic_stage_id));
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar el periodo"));
        } finally {
            setSaveLoading(false);
        }
    };

    return { formData, updateFormField, isEdit, loading, saveLoading, error, saveError, handleSave };
};
