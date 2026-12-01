import { useEffect, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { createGradeConfig, getGradeConfig, updateGradeConfig } from "@/services/gradeConfig.service";
import { useAuthStore } from "@/store/useAuthStore";

import { gradeConfigsListPath } from "../constants";
import {
    ConfigForm,
    checkForm,
    cleanApiMessage,
    emptyForm,
    fieldsTo,
    fromApi,
    scopeTo,
    suggestedKey,
} from "../lib/configForm";

// Changing a parent of the scope clears what depends on it.
const DEPENDENTS: Partial<Record<keyof ConfigForm, (keyof ConfigForm)[]>> = {
    academic_stage_id: ["academic_program_id", "academic_modality_id"],
    academic_program_id: ["academic_modality_id"],
};

// `gradeConfigId`: edit that config. Otherwise create one, of `initialStage`,
// or a new version of `fromId` (its scope and settings, a new date).
export const useGradeConfigForm = (gradeConfigId?: string, initialStage?: string, fromId?: string) => {
    const router = useRouter();
    const personId = useAuthStore((state) => state.personId);
    const isEdit = !!gradeConfigId;
    const sourceId = gradeConfigId ?? fromId;

    const [form, setForm] = useState<ConfigForm>(() => emptyForm(initialStage));
    const [loading, setLoading] = useState(!!sourceId);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (!sourceId) return;
        let cancelled = false;
        setLoading(true);
        getGradeConfig({ schoolId: getOrgConfig().schoolId, gradeConfigId: sourceId })
            .then((config) => {
                if (cancelled) return;
                const loaded = fromApi(config);
                // A new version: same scope and settings, its own key and date.
                setForm(
                    isEdit ? loaded : { ...loaded, grade_config_id: "", effective_date: emptyForm().effective_date },
                );
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar la configuración")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [sourceId, isEdit]);

    const setField = <K extends keyof ConfigForm>(field: K, value: ConfigForm[K]) =>
        setForm((prev) => {
            const next = { ...prev, [field]: value };
            DEPENDENTS[field]?.forEach((dependent) => {
                (next[dependent] as string) = "";
            });
            return next;
        });

    const handleSave = async () => {
        const problem = checkForm(form);
        setSaveError(problem);
        if (problem) return;
        try {
            setSaveLoading(true);
            const { schoolId } = getOrgConfig();
            const userId = personId ? String(personId) : null;
            const fields = fieldsTo(form);
            if (gradeConfigId) {
                await updateGradeConfig({ schoolId, gradeConfigId, dto: { ...fields, modified_by: userId } });
            } else {
                await createGradeConfig({
                    schoolId,
                    dto: {
                        ...fields,
                        ...scopeTo(form),
                        school_id: String(schoolId),
                        grade_config_id: form.grade_config_id.trim() || suggestedKey(form),
                        created_by: userId,
                    },
                });
            }
            router.push(gradeConfigsListPath(form.academic_stage_id));
        } catch (err) {
            setSaveError(cleanApiMessage(getApiErrorMessage(err, "Error al guardar la configuración")));
        } finally {
            setSaveLoading(false);
        }
    };

    return {
        form,
        setForm,
        setField,
        isEdit,
        isNewVersion: !isEdit && !!fromId,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
    };
};
