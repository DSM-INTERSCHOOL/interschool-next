"use client";

import { useEffect, useRef, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { FormulaHelp, FormulaRead, FormulaValidation } from "@/interfaces/IFormula";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import {
    createFormula,
    getFormula,
    getFormulaHelp,
    recalculateFormula,
    updateFormula,
    validateFormula,
} from "@/services/formula.service";
import { useAuthStore } from "@/store/useAuthStore";

import { ErrorAlert, FormSection, TextField } from "../components/FormFields";
import { FormulaEditor } from "./components/FormulaEditor";
import { FormulaHelpPanel } from "./components/FormulaHelpPanel";
import { FormulaPreviewPanel } from "./components/FormulaPreviewPanel";
import { FormulaRecalcModal, FormulaRecalcState } from "./components/FormulaRecalcModal";
import { FORMULAS_PATH, FORMULA_EXAMPLE, formatTimestamp } from "./constants";

// A formula of the catalog: its key, name and text, checked as it is typed,
// with how it is written and a test with a student's grades. Saving one that
// terms use offers to recalculate their grades.
export default function FormulaFormPage({ formulaId }: { formulaId?: string }) {
    const router = useRouter();
    const personId = useAuthStore((state) => state.personId);
    const isEdit = !!formulaId;
    const [key, setKey] = useState("");
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [expression, setExpression] = useState("");
    const [saved, setSaved] = useState<FormulaRead | null>(null);
    const [loading, setLoading] = useState(isEdit);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [validation, setValidation] = useState<FormulaValidation | null>(null);
    const [validating, setValidating] = useState(false);
    const [help, setHelp] = useState<FormulaHelp | null>(null);
    const [showHelp, setShowHelp] = useState(true);
    const [recalc, setRecalc] = useState<FormulaRecalcState | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        getFormulaHelp({ schoolId: getOrgConfig().schoolId })
            .then(setHelp)
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        if (!formulaId) return;
        let cancelled = false;
        getFormula({ schoolId: getOrgConfig().schoolId, formulaId })
            .then((formula) => {
                if (cancelled) return;
                setSaved(formula);
                setKey(formula.formula_id);
                setName(formula.name);
                setDescription(formula.description ?? "");
                setExpression(formula.expression);
            })
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar la fórmula")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [formulaId]);

    // Checked a moment after it stops changing.
    useEffect(() => {
        setValidation(null);
        if (!expression.trim()) return;
        let cancelled = false;
        setValidating(true);
        const timer = setTimeout(() => {
            validateFormula({ schoolId: getOrgConfig().schoolId, expression })
                .then((result) => !cancelled && setValidation(result))
                .catch(() => undefined)
                .finally(() => !cancelled && setValidating(false));
        }, 400);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [expression]);

    const insert = (text: string) => {
        const textarea = textareaRef.current;
        const start = textarea?.selectionStart ?? expression.length;
        const end = textarea?.selectionEnd ?? expression.length;
        setExpression(`${expression.slice(0, start)}${text}${expression.slice(end)}`);
        requestAnimationFrame(() => {
            textareaRef.current?.focus();
            textareaRef.current?.setSelectionRange(start + text.length, start + text.length);
        });
    };

    const goToList = () => router.push(FORMULAS_PATH);

    const validate = (): string | null => {
        if (!isEdit) {
            if (!key.trim()) return "La clave es requerida";
            if (!/^[A-Za-z0-9_.-]{1,40}$/.test(key.trim()))
                return "La clave lleva de 1 a 40 letras, números, '_', '-' o '.' (sin espacios)";
        }
        if (!name.trim()) return "El nombre es requerido";
        if (!expression.trim()) return "La fórmula es requerida";
        if (validation && !validation.valid) return "La fórmula tiene errores: corrígelos antes de guardar";
        return null;
    };

    const handleSave = async () => {
        const problem = validate();
        setSaveError(problem);
        if (problem) return;
        const { schoolId } = getOrgConfig();
        const dto = {
            name: name.trim(),
            description: description.trim() || null,
            expression,
            person_id: personId ? String(personId) : null,
        };
        try {
            setSaving(true);
            if (!formulaId) {
                await createFormula({ schoolId, dto: { ...dto, formula_id: key.trim() } });
                goToList();
                return;
            }
            const updated = await updateFormula({ schoolId, formulaId, dto });
            setSaved(updated);
            if (!updated.terms.length) {
                goToList();
                return;
            }
            const counted = await recalculateFormula({ schoolId, formulaId, dryRun: true }).catch(() => null);
            if (!counted || counted.evaluated === 0) {
                goToList();
                return;
            }
            setRecalc({
                phase: "ask",
                saved: "La fórmula se guardó",
                evaluated: counted.evaluated,
                terms: counted.terms.length,
            });
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar la fórmula"));
        } finally {
            setSaving(false);
        }
    };

    const runRecalc = async () => {
        if (!formulaId || !recalc) return;
        setRecalc({ ...recalc, phase: "running" });
        try {
            const result = await recalculateFormula({ schoolId: getOrgConfig().schoolId, formulaId });
            setRecalc({
                ...recalc,
                phase: "done",
                result: {
                    saved: result.saved,
                    failed: result.failed,
                    errors: result.terms.flatMap((term) => term.errors ?? []),
                },
            });
        } catch (err) {
            setRecalc({ ...recalc, phase: "error", error: getApiErrorMessage(err, "Error al recalcular") });
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando fórmula..." />
            </div>
        );
    }

    const invalid = !expression.trim() || validation?.valid === false;

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <div className="flex justify-end">
                    <Link href={FORMULAS_PATH} className="btn btn-ghost">
                        <span className="iconify lucide--arrow-left size-4"></span>
                        Regresar
                    </Link>
                </div>
                <ErrorAlert message={error} />

                <FormSection title="Identificación">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                        <TextField
                            label="Clave"
                            value={key}
                            onChange={setKey}
                            placeholder="Ej. P10-DERECHO"
                            disabled={isEdit}
                            hint={isEdit ? "No se puede modificar." : "Letras, números, '_', '-' o '.'"}
                        />
                        <TextField
                            label="Nombre"
                            value={name}
                            onChange={setName}
                            placeholder="Ej. Resultado con derecho por faltas"
                            className="md:col-span-3"
                        />
                        <TextField
                            label="Descripción"
                            value={description}
                            onChange={setDescription}
                            placeholder="Opcional"
                            className="md:col-span-4"
                        />
                    </div>
                </FormSection>

                {saved && (
                    <div className="text-base-content/60 mt-2 text-xs">
                        Última modificación: {formatTimestamp(saved.modified)}
                        {saved.modified_by ? ` por ${saved.modified_by}` : ""}
                        {saved.terms.length > 0 && (
                            <>
                                {" "}
                                · La usan:{" "}
                                {saved.terms
                                    .map(
                                        (term) =>
                                            `${term.description || term.term_id} (${term.academic_year_id}, ${term.academic_stage_id})`,
                                    )
                                    .join(", ")}
                            </>
                        )}
                    </div>
                )}

                <FormSection title="Fórmula">
                    <div className="mb-2 flex flex-wrap justify-end gap-2">
                        {!expression.trim() && (
                            <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setExpression(FORMULA_EXAMPLE)}>
                                <span className="iconify lucide--file-code size-4"></span>
                                Usar ejemplo
                            </button>
                        )}
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp(!showHelp)}>
                            <span className="iconify lucide--circle-help size-4"></span>
                            {showHelp ? "Ocultar ayuda" : "Ver ayuda"}
                        </button>
                    </div>
                    <div className={`grid grid-cols-1 gap-4 ${showHelp ? "lg:grid-cols-3" : ""}`}>
                        <div className={showHelp ? "lg:col-span-2" : ""}>
                            <FormulaEditor
                                value={expression}
                                onChange={setExpression}
                                validation={validation}
                                validating={validating}
                                textareaRef={textareaRef}
                            />
                        </div>
                        {showHelp && <FormulaHelpPanel help={help} onInsert={insert} />}
                    </div>
                </FormSection>

                <FormSection title="Probar con un alumno">
                    <FormulaPreviewPanel expression={expression} disabled={invalid} />
                </FormSection>

                <ErrorAlert message={saveError} />
                <div className="mt-6 flex justify-end gap-2">
                    <Link href={FORMULAS_PATH} className="btn btn-ghost">
                        Cancelar
                    </Link>
                    <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                        {saving ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : isEdit ? (
                            "Actualizar"
                        ) : (
                            "Guardar"
                        )}
                    </button>
                </div>

                <FormulaRecalcModal recalc={recalc} onRecalc={runRecalc} onFinish={goToList} />
            </div>
        </div>
    );
}
