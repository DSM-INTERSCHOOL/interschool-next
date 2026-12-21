import { useEffect, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { GradeRecalcResult } from "@/interfaces/IGradeConfig";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import {
    createGradeConfig,
    getGradeConfig,
    recalculateGradeConfig,
    updateGradeConfig,
} from "@/services/gradeConfig.service";
import { useAuthStore } from "@/store/useAuthStore";

import { curriculumEditPath } from "../../curriculums/constants";
import { courseGradeConfigPath, gradeConfigsListPath } from "../constants";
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

export interface ConfigAudit {
    created: string;
    created_by: string | null;
    modified: string;
    modified_by: string | null;
    recalculated: string | null;
    recalculated_by: string | null;
    recalculated_grades: number | null;
}

export interface RecalcState {
    gradeConfigId: string;
    // after saving the config, or from its "Recalcular" button (it stays on the page)
    source: "SAVE" | "BUTTON";
    phase: "counting" | "ask" | "running" | "done" | "error";
    counted: GradeRecalcResult;
    result?: GradeRecalcResult;
    error?: string;
}

// Changing a parent of the scope clears what depends on it.
const DEPENDENTS: Partial<Record<keyof ConfigForm, (keyof ConfigForm)[]>> = {
    academic_stage_id: ["campus_id", "academic_program_id", "academic_modality_id"],
    academic_program_id: ["academic_modality_id"],
};

// Where the form goes back to: the course or curriculum of their configs,
// else the list of its stage.
export const configReturnPath = (form: ConfigForm, initialStage?: string) =>
    form.course_id
        ? courseGradeConfigPath(form.course_id)
        : form.curriculum_id
          ? curriculumEditPath(form.curriculum_id)
          : gradeConfigsListPath(form.academic_stage_id || initialStage);

// `gradeConfigId`: edit that config. Otherwise create one, of `initialStage`,
// or a new version of `fromId` (its scope and settings, a new date). With
// `curriculumId` / `courseId`, a config of that curriculum / root course;
// from the config it inherits (`fromId`: a general one, or for a course its
// curriculum's), a copy of it from its same date, so it keeps what it had
// until something is changed.
export const useGradeConfigForm = (
    gradeConfigId?: string,
    initialStage?: string,
    fromId?: string,
    curriculumId?: string,
    courseId?: string,
) => {
    const router = useRouter();
    const personId = useAuthStore((state) => state.personId);
    const isEdit = !!gradeConfigId;
    const sourceId = gradeConfigId ?? fromId;

    const [form, setForm] = useState<ConfigForm>(() => emptyForm(initialStage, curriculumId, courseId));
    // The source of a new config is the one a curriculum or course inherits:
    // where it comes from (null: a new version of its own).
    const [copiedFrom, setCopiedFrom] = useState<"CURRICULUM" | "GENERAL" | null>(null);
    const [loading, setLoading] = useState(!!sourceId);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    // Who changed it and recalculated its grades last (an edited config).
    const [audit, setAudit] = useState<ConfigAudit | null>(null);
    // After saving: recalculate the grades it applies to?
    const [recalc, setRecalc] = useState<RecalcState | null>(null);

    useEffect(() => {
        if (!sourceId) return;
        let cancelled = false;
        setLoading(true);
        getGradeConfig({ schoolId: getOrgConfig().schoolId, gradeConfigId: sourceId })
            .then((config) => {
                if (cancelled) return;
                const loaded = fromApi(config);
                if (isEdit) {
                    setAudit({
                        created: config.created,
                        created_by: config.created_by ?? null,
                        modified: config.modified,
                        modified_by: config.modified_by ?? null,
                        recalculated: config.recalculated ?? null,
                        recalculated_by: config.recalculated_by ?? null,
                        recalculated_grades: config.recalculated_grades ?? null,
                    });
                    return setForm(loaded);
                }
                const inherited = courseId ? !config.course_id : !!curriculumId && !config.curriculum_id;
                if (inherited) {
                    // The inherited config, copied as its own.
                    setCopiedFrom(config.curriculum_id ? "CURRICULUM" : "GENERAL");
                    return setForm({
                        ...loaded,
                        ...emptyForm("", curriculumId, courseId),
                        effective_date: loaded.effective_date || emptyForm().effective_date,
                        general: loaded.general,
                        type_rules: loaded.type_rules,
                        term_rules: loaded.term_rules,
                    });
                }
                // A new version: same scope and settings, its own key and date.
                setForm({ ...loaded, grade_config_id: "", effective_date: emptyForm().effective_date });
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar la configuración")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [sourceId, isEdit, curriculumId, courseId]);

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
            let savedId = gradeConfigId ?? "";
            if (gradeConfigId) {
                await updateGradeConfig({ schoolId, gradeConfigId, dto: { ...fields, modified_by: userId } });
            } else {
                const created = await createGradeConfig({
                    schoolId,
                    dto: {
                        ...fields,
                        ...scopeTo(form),
                        school_id: String(schoolId),
                        grade_config_id: form.grade_config_id.trim() || suggestedKey(form),
                        created_by: userId,
                    },
                });
                savedId = created.grade_config_id;
            }
            // Grades it applies to: ask whether to recalculate them.
            try {
                const counted = await recalculateGradeConfig({
                    schoolId,
                    gradeConfigId: savedId,
                    dryRun: true,
                    personId: userId,
                });
                if (counted.grades > 0) {
                    setRecalc({ gradeConfigId: savedId, source: "SAVE", phase: "ask", counted });
                    return;
                }
            } catch {
                // Saved: without the count, it is recalculated when grades change.
            }
            router.push(configReturnPath(form));
        } catch (err) {
            setSaveError(cleanApiMessage(getApiErrorMessage(err, "Error al guardar la configuración")));
        } finally {
            setSaveLoading(false);
        }
    };

    const runRecalc = async () => {
        if (!recalc) return;
        setRecalc({ ...recalc, phase: "running" });
        try {
            const result = await recalculateGradeConfig({
                schoolId: getOrgConfig().schoolId,
                gradeConfigId: recalc.gradeConfigId,
                personId: personId ? String(personId) : null,
            });
            setRecalc({ ...recalc, phase: "done", result });
            if (result.recalculated)
                setAudit(
                    (prev) =>
                        prev && {
                            ...prev,
                            recalculated: result.recalculated ?? null,
                            recalculated_by: result.recalculated_by ?? null,
                            recalculated_grades: result.grades,
                        },
                );
        } catch (err) {
            setRecalc({
                ...recalc,
                phase: "error",
                error: getApiErrorMessage(err, "No se pudieron recalcular las calificaciones"),
            });
        }
    };

    // The "Recalcular" button of a saved config: counts its grades, then asks.
    const startRecalc = async () => {
        if (!gradeConfigId) return;
        const empty = { grade_config_id: gradeConfigId, courses: 0, grades: 0, students: 0, dry_run: true };
        setRecalc({ gradeConfigId, source: "BUTTON", phase: "counting", counted: empty });
        try {
            const counted = await recalculateGradeConfig({
                schoolId: getOrgConfig().schoolId,
                gradeConfigId,
                dryRun: true,
                personId: personId ? String(personId) : null,
            });
            setRecalc({ gradeConfigId, source: "BUTTON", phase: "ask", counted });
        } catch (err) {
            setRecalc({
                gradeConfigId,
                source: "BUTTON",
                phase: "error",
                counted: empty,
                error: getApiErrorMessage(err, "No se pudieron contar las calificaciones"),
            });
        }
    };

    // After saving: leaves the form (recalculated or not: the config is
    // saved). From the button: stays on it.
    const finishSave = () => {
        const source = recalc?.source;
        setRecalc(null);
        if (source !== "BUTTON") router.push(configReturnPath(form));
    };

    return {
        form,
        setForm,
        setField,
        isEdit,
        isNewVersion: !isEdit && !!fromId && !copiedFrom,
        copiedFrom,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
        audit,
        recalc,
        startRecalc,
        runRecalc,
        finishSave,
    };
};
