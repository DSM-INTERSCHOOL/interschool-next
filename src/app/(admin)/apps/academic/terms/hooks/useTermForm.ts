import { useEffect, useMemo, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { FormulaRead } from "@/interfaces/IFormula";
import { TermFields, TermKey, TermRead } from "@/interfaces/ITerm";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getFormulas, recalculateFormulaTerm } from "@/services/formula.service";
import {
    associateSubTerm,
    createTerm,
    disassociateSubTerm,
    getSubTerms,
    getTerm,
    getTerms,
    updateTerm,
} from "@/services/term.service";
import { useAuthStore } from "@/store/useAuthStore";

import { FormulaRecalcState } from "../../formulas/components/FormulaRecalcModal";
import { fromDateTimeInput, isCalculatedType, termsListPath, toDateInput, toDateTimeInput } from "../constants";
import {
    SubTermsDefinition,
    checkDefinition,
    definitionFromApi,
    emptyDefinition,
    relationChanges,
} from "../lib/subTerms";

// Times are kept in the inputs' formats ("YYYY-MM-DDTHH:MM", "YYYY-MM-DD").
export interface TermFormData {
    academic_year_id: string;
    academic_stage_id: string;
    // the campus whose term it is; "": the general one (every campus without
    // terms of its own for the stage and year)
    campus_id: string;
    term_id: string;
    description: string;
    academic_program_id: string;
    academic_modality_id: string;
    type: string;
    opening_time: string;
    closing_time: string;
    publication_time: string;
    attendance_start_date: string;
    attendance_end_date: string;
    is_filtered: boolean;
    filter_condition: string;
    filter_formula: string;
    // Of a calculated term: from its sub-terms, or with a formula of the catalog.
    calculation_mode: CalculationMode;
    formula_id: string;
}

export type CalculationMode = "SUBPERIODOS" | "FORMULA";

const emptyForm = (year = "", stage = "", campus = ""): TermFormData => ({
    academic_year_id: year,
    academic_stage_id: stage,
    campus_id: campus,
    term_id: "",
    description: "",
    academic_program_id: "",
    academic_modality_id: "",
    type: "ORDINARIO",
    opening_time: "",
    closing_time: "",
    publication_time: "",
    attendance_start_date: "",
    attendance_end_date: "",
    is_filtered: false,
    filter_condition: "",
    filter_formula: "",
    calculation_mode: "SUBPERIODOS",
    formula_id: "",
});

// Changing a parent clears what depends on it.
const DEPENDENTS: Partial<Record<keyof TermFormData, (keyof TermFormData)[]>> = {
    academic_year_id: ["campus_id"],
    academic_stage_id: ["academic_program_id", "academic_modality_id", "campus_id"],
    academic_program_id: ["academic_modality_id"],
};

const orNull = (value: string) => value.trim() || null;

// `termKey` set: edit that term; otherwise create (year/stage prefilled).
// A result term (type RESULTADO) also keeps its definition: the terms it is
// calculated from, saved with it.
export const useTermForm = (
    initialKey?: TermKey,
    initialYear?: string,
    initialStage?: string,
    initialCampus?: string,
) => {
    const router = useRouter();
    const personId = useAuthStore((state) => state.personId);
    // A term created here whose definition failed to save is edited from then on.
    const [createdKey, setCreatedKey] = useState<TermKey | undefined>();
    const termKey = initialKey ?? createdKey;
    const isEdit = !!termKey;
    const { academicYearId, academicStageId, termId, campusId } = termKey ?? {};

    const [formData, setFormData] = useState<TermFormData>(() => emptyForm(initialYear, initialStage, initialCampus));
    const [loading, setLoading] = useState(isEdit);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    // The definition as saved and as edited.
    const [savedDefinition, setSavedDefinition] = useState<SubTermsDefinition>(emptyDefinition);
    const [definition, setDefinition] = useState<SubTermsDefinition>(emptyDefinition);
    const [yearTerms, setYearTerms] = useState<TermRead[]>([]);
    const [yearTermsLoading, setYearTermsLoading] = useState(false);
    // The catalog of formulas; after saving in formula mode, the recalculation offered.
    const [formulas, setFormulas] = useState<FormulaRead[]>([]);
    const [recalc, setRecalc] = useState<FormulaRecalcState | null>(null);
    const [savedKey, setSavedKey] = useState<TermKey | null>(null);

    const reloadFormulas = () =>
        getFormulas({ schoolId: getOrgConfig().schoolId })
            .then(setFormulas)
            .catch(() => undefined);
    useEffect(() => {
        reloadFormulas();
    }, []);

    useEffect(() => {
        if (!academicYearId || !academicStageId || !termId) return;
        let cancelled = false;
        setLoading(true);
        const key = { academicYearId, academicStageId, termId, campusId };
        Promise.all([
            getTerm({ schoolId: getOrgConfig().schoolId, ...key }),
            getSubTerms({ schoolId: getOrgConfig().schoolId, ...key }),
        ])
            .then(([term, subTerms]) => {
                if (cancelled) return;
                // In formula mode its sub-terms are those its formula reads (kept by the API).
                const byFormula = term.calculation_mode === "FORMULA";
                const loaded = byFormula ? emptyDefinition() : definitionFromApi(subTerms);
                setSavedDefinition(loaded);
                setDefinition(loaded);
                setFormData({
                    academic_year_id: term.academic_year_id,
                    academic_stage_id: term.academic_stage_id,
                    campus_id: term.campus_id ?? "",
                    term_id: term.term_id,
                    description: term.description ?? "",
                    academic_program_id: term.academic_program_id ?? "",
                    academic_modality_id: term.academic_modality_id ?? "",
                    type: term.type ?? "",
                    opening_time: toDateTimeInput(term.opening_time),
                    closing_time: toDateTimeInput(term.closing_time),
                    publication_time: toDateTimeInput(term.publication_time),
                    attendance_start_date: toDateInput(term.attendance_start_date),
                    attendance_end_date: toDateInput(term.attendance_end_date),
                    is_filtered: !!term.is_filtered,
                    filter_condition: term.filter_condition ?? "",
                    filter_formula: term.filter_formula ?? "",
                    calculation_mode: term.calculation_mode === "FORMULA" ? "FORMULA" : "SUBPERIODOS",
                    formula_id: term.formula_id ?? "",
                });
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar el periodo")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [academicYearId, academicStageId, termId, campusId]);

    // The terms of the year and stage (every campus's); a result term can
    // depend on those of its own campus.
    const year = formData.academic_year_id;
    const stage = formData.academic_stage_id;
    const campus = formData.campus_id;
    useEffect(() => {
        setYearTerms([]);
        if (!year || !stage) return;
        let cancelled = false;
        setYearTermsLoading(true);
        getTerms({ schoolId: getOrgConfig().schoolId, academicYearId: year, academicStageId: stage })
            .then((terms) => !cancelled && setYearTerms(terms))
            .catch(() => undefined)
            .finally(() => !cancelled && setYearTermsLoading(false));
        return () => {
            cancelled = true;
        };
    }, [year, stage]);
    const candidates = useMemo(
        () =>
            yearTerms.filter(
                (term) => (term.campus_id ?? "") === campus && term.term_id !== (termId ?? formData.term_id.trim()),
            ),
        [yearTerms, campus, termId, formData.term_id],
    );
    // The campuses with terms of their own for the year and stage: a new term
    // can be of one of them (or general). A campus gets its own terms by
    // copying the general ones (in the list), not one by one: from its first
    // own term on, it no longer takes any general one.
    const ownCampuses = useMemo(
        () => [...new Set(yearTerms.map((term) => term.campus_id ?? "").filter(Boolean))],
        [yearTerms],
    );

    // A result or final term: calculated from its dependents.
    const isResult = isCalculatedType(formData.type);
    const byFormula = isResult && formData.calculation_mode === "FORMULA";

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
            if (!/^\d+$/.test(formData.term_id.trim())) return "La clave del periodo debe ser numérica";
            if (formData.campus_id && !yearTermsLoading && !ownCampuses.includes(formData.campus_id))
                return "El plantel aún no tiene periodos propios de este nivel y ciclo: cópialos primero desde la lista de periodos";
        }
        if (!formData.description.trim()) return "La descripción es requerida";
        if (!formData.type) return "El tipo es requerido";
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
        if (byFormula) {
            if (!formData.formula_id) return "Elige la fórmula con la que se calcula el periodo";
        } else if (isResult) {
            const problem = checkDefinition(definition);
            if (problem) return problem;
            const ownKey = termId ?? formData.term_id.trim();
            if (definition.dependents.some((dependent) => dependent.newTerm && dependent.term_id === ownKey))
                return `El periodo nuevo ${ownKey} tiene la misma clave que este periodo`;
        }
        return null;
    };

    // Its dependents: the new terms are made, then the relations that changed.
    // Without the result type, its dependents are removed.
    // `created`: the new terms made (they aren't made again on a retry).
    const saveDefinition = async (key: TermKey, fields: TermFields, created: Set<string>) => {
        const { schoolId } = getOrgConfig();
        const wanted = isResult ? definition : emptyDefinition();
        for (const dependent of wanted.dependents) {
            if (!dependent.newTerm || created.has(dependent.term_id)) continue;
            const draft = dependent.newTerm;
            await createTerm({
                schoolId,
                dto: {
                    ...fields,
                    description: draft.description,
                    type: draft.type,
                    opening_time: fromDateTimeInput(draft.opening_time),
                    closing_time: fromDateTimeInput(draft.closing_time),
                    publication_time: fromDateTimeInput(draft.publication_time),
                    attendance_start_date: null,
                    attendance_end_date: null,
                    is_filtered: false,
                    filter_condition: null,
                    filter_formula: null,
                    school_id: String(schoolId),
                    academic_year_id: key.academicYearId,
                    academic_stage_id: key.academicStageId,
                    campus_id: key.campusId || null,
                    term_id: draft.term_id,
                    created_by: fields.modified_by,
                },
            });
            created.add(dependent.term_id);
        }
        const { remove, add } = relationChanges(savedDefinition, wanted);
        for (const subTermId of remove) await disassociateSubTerm({ schoolId, ...key, subTermId });
        for (const { termId: subTermId, payload } of add)
            await associateSubTerm({ schoolId, ...key, subTermId, payload });
    };

    const listPath = () => termsListPath(formData.academic_year_id, formData.academic_stage_id);

    // Saved in formula mode: its grades can be calculated now with the formula.
    const offerRecalc = async (key: TermKey) => {
        const counted = await recalculateFormulaTerm({ schoolId: getOrgConfig().schoolId, ...key, dryRun: true }).catch(
            () => null,
        );
        if (!counted || counted.evaluated === 0) {
            router.push(listPath());
            return;
        }
        setSavedKey(key);
        setRecalc({ phase: "ask", saved: "El periodo se guardó", evaluated: counted.evaluated, terms: 1 });
    };

    const runRecalc = async () => {
        if (!savedKey || !recalc) return;
        setRecalc({ ...recalc, phase: "running" });
        try {
            const result = await recalculateFormulaTerm({ schoolId: getOrgConfig().schoolId, ...savedKey });
            setRecalc({
                ...recalc,
                phase: "done",
                result: { saved: result.saved ?? 0, failed: result.failed ?? 0, errors: result.errors ?? [] },
            });
        } catch (err) {
            setRecalc({ ...recalc, phase: "error", error: getApiErrorMessage(err, "Error al recalcular") });
        }
    };

    const finishRecalc = () => router.push(listPath());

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
                opening_time: fromDateTimeInput(formData.opening_time),
                closing_time: fromDateTimeInput(formData.closing_time),
                publication_time: fromDateTimeInput(formData.publication_time),
                attendance_start_date: orNull(formData.attendance_start_date),
                attendance_end_date: orNull(formData.attendance_end_date),
                is_filtered: formData.is_filtered,
                filter_condition: formData.is_filtered ? orNull(formData.filter_condition) : null,
                filter_formula: formData.is_filtered ? orNull(formData.filter_formula) : null,
                calculation_mode: isResult ? formData.calculation_mode : null,
                formula_id: byFormula ? formData.formula_id : null,
                modified_by: userId,
            };
            let key = termKey;
            if (key) {
                await updateTerm({ schoolId, ...key, dto: fields });
            } else {
                await createTerm({
                    schoolId,
                    dto: {
                        ...fields,
                        school_id: String(schoolId),
                        academic_year_id: formData.academic_year_id,
                        academic_stage_id: formData.academic_stage_id,
                        campus_id: orNull(formData.campus_id),
                        term_id: formData.term_id.trim(),
                        created_by: userId,
                    },
                });
                key = {
                    academicYearId: formData.academic_year_id,
                    academicStageId: formData.academic_stage_id,
                    termId: formData.term_id.trim(),
                    campusId: orNull(formData.campus_id),
                };
            }
            if (byFormula) {
                // Its sub-terms are set by the API from the formula.
                await offerRecalc(key);
                return;
            }
            const created = new Set<string>();
            try {
                await saveDefinition(key, fields, created);
            } catch (err) {
                setDefinition((prev) => ({
                    ...prev,
                    dependents: prev.dependents.map((dependent) =>
                        created.has(dependent.term_id) ? { ...dependent, newTerm: undefined } : dependent,
                    ),
                }));
                // The term is saved: from now on it is edited, with what got saved.
                if (!termKey) setCreatedKey(key);
                else setSavedDefinition(definitionFromApi(await getSubTerms({ schoolId, ...key }).catch(() => [])));
                setSaveError(
                    `El periodo se guardó, pero no su definición completa: ${getApiErrorMessage(err, "error al guardar los periodos dependientes")}`,
                );
                return;
            }
            router.push(termsListPath(formData.academic_year_id, formData.academic_stage_id));
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar el periodo"));
        } finally {
            setSaveLoading(false);
        }
    };

    return {
        formData,
        updateFormField,
        isEdit,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
        isResult,
        definition,
        setDefinition,
        savedDefinition,
        candidates,
        candidatesLoading: yearTermsLoading,
        ownCampuses,
        byFormula,
        formulas,
        reloadFormulas,
        recalc,
        runRecalc,
        finishRecalc,
    };
};
