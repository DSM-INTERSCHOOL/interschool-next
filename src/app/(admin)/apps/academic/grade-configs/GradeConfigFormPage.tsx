"use client";

import { ReactNode, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";

import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField, TextField } from "../components/FormFields";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { TermRuleCard, TypeRuleCard, describeTermRule } from "./components/RuleCards";
import {
    FormatFields,
    LetterScaleEditor,
    RoundingFields,
    ScaleFields,
    SpecialMarksEditor,
} from "./components/SettingsFields";
import { UncoveredTermsAlert } from "./components/UncoveredTermsAlert";
import { COURSE_TYPE_OPTIONS, TERM_RULE_TYPE_OPTIONS, formatDate, gradeConfigsListPath } from "./constants";
import { useGradeConfigForm } from "./hooks/useGradeConfigForm";
import { useStageCoverage } from "./hooks/useStageCoverage";
import {
    ConfigForm,
    SettingsForm,
    TermRuleForm,
    TypeRuleForm,
    defaultSettings,
    describeSettings,
    generalLettersNeeded,
    mergedSettings,
    newId,
    suggestedKey,
    uncoveredTerms,
    usesLetters,
} from "./lib/configForm";

interface GradeConfigFormPageProps {
    gradeConfigId?: string;
    initialStage?: string;
    fromId?: string; // create a new version of this config
}

const Card = ({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) => (
    <div className="card bg-base-100 shadow-lg">
        <div className="card-body">
            <h3 className="card-title text-base">{title}</h3>
            {description && <p className="text-base-content/60 -mt-1 mb-2 text-sm">{description}</p>}
            {children}
        </div>
    </div>
);

const SubHeading = ({ children }: { children: string }) => (
    <h4 className="text-base-content/70 mt-5 mb-1 text-xs font-semibold uppercase first:mt-0">{children}</h4>
);

// Types not in another rule than `own`.
const takenTypes = <R extends { id: number }>(rules: R[], own: R, typesOf: (rule: R) => string[]) =>
    new Set(rules.filter((rule) => rule.id !== own.id).flatMap(typesOf));

export default function GradeConfigFormPage({ gradeConfigId, initialStage, fromId }: GradeConfigFormPageProps) {
    const { form, setForm, setField, isEdit, isNewVersion, loading, saveLoading, error, saveError, handleSave } =
        useGradeConfigForm(gradeConfigId, initialStage, fromId);
    const { stages, programs, modalities } = useAcademicOptions();
    const coverage = useStageCoverage(form.academic_stage_id);
    const uncovered = useMemo(
        () => uncoveredTerms(coverage.terms, coverage.configs, form, gradeConfigId),
        [coverage.terms, coverage.configs, form, gradeConfigId],
    );
    // Saving while open terms are left out asks first.
    const [confirmUncovered, setConfirmUncovered] = useState(false);
    const save = () => (uncovered.length ? setConfirmUncovered(true) : handleSave());

    const stagePrograms = useMemo(
        () => programs.filter((program) => !program.stageKey || program.stageKey === form.academic_stage_id),
        [programs, form.academic_stage_id],
    );
    const programModalities = useMemo(
        () => modalities.filter((modality) => !modality.programKey || modality.programKey === form.academic_program_id),
        [modalities, form.academic_program_id],
    );

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando configuración..." />
            </div>
        );
    }

    const patchGeneral = (patch: Partial<SettingsForm>) =>
        setForm((prev) => ({ ...prev, general: { ...prev.general, ...patch } }));
    const update = <K extends "type_rules" | "term_rules">(key: K, rules: ConfigForm[K]) =>
        setForm((prev) => ({ ...prev, [key]: rules }));

    const usedCourseTypes = new Set(form.type_rules.flatMap((rule) => rule.course_types));
    const usedTermTypes = new Set(form.term_rules.flatMap((rule) => rule.term_types));
    const lettersNeeded = generalLettersNeeded(form);
    const lettersUsers = [form.general, ...form.type_rules.map((rule) => mergedSettings(form.general, rule))].filter(
        usesLetters,
    );
    const scopeLocked = isEdit ? "No se puede modificar; para otro alcance crea otra configuración." : undefined;

    return (
        <div className="space-y-6">
            <ErrorAlert message={error} />
            {isNewVersion && (
                <div className="alert alert-info">
                    <span className="iconify lucide--copy-plus size-5"></span>
                    <div>
                        Nueva versión con los ajustes de <b>{fromId}</b>. Indica desde qué fecha aplica: los periodos
                        que abran desde ese día la usarán; los anteriores siguen con la versión anterior.
                    </div>
                </div>
            )}

            <Card
                title="Alcance y vigencia"
                description="A un curso se le aplica la configuración más específica que coincide con él (nivel; luego programa, modalidad y grado) y, de ella, la versión con la fecha efectiva más reciente al abrir el periodo que se califica.">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <SelectField
                        label="Nivel académico"
                        value={form.academic_stage_id}
                        options={stages}
                        onChange={(value) => setField("academic_stage_id", value)}
                        placeholder="Selecciona un nivel"
                        disabled={isEdit}
                        hint={scopeLocked}
                    />
                    <SelectField
                        label="Programa"
                        value={form.academic_program_id}
                        options={stagePrograms}
                        onChange={(value) => setField("academic_program_id", value)}
                        placeholder="Todos los programas"
                        disabled={isEdit || !form.academic_stage_id}
                    />
                    <SelectField
                        label="Modalidad"
                        value={form.academic_modality_id}
                        options={programModalities}
                        onChange={(value) => setField("academic_modality_id", value)}
                        placeholder="Todas las modalidades"
                        disabled={isEdit || !form.academic_program_id}
                    />
                    <TextField
                        label="Grado"
                        value={form.program_year_id}
                        onChange={(value) => setField("program_year_id", value)}
                        placeholder="Todos los grados"
                        disabled={isEdit}
                        hint={isEdit ? undefined : "La clave del grado del curso (ej. 1). Vacío: todos."}
                    />
                    <TextField
                        label="Fecha efectiva"
                        type="date"
                        value={form.effective_date}
                        onChange={(value) => setField("effective_date", value)}
                        hint="Aplica a los periodos que abren desde este día."
                    />
                    <TextField
                        label="Clave"
                        value={form.grade_config_id}
                        onChange={(value) => setField("grade_config_id", value)}
                        placeholder={isEdit ? undefined : suggestedKey(form) || "Se genera del alcance y la fecha"}
                        disabled={isEdit}
                        hint={isEdit ? "No se puede modificar." : "Opcional: si la dejas vacía se usa la sugerida."}
                    />
                </div>
                <UncoveredTermsAlert uncovered={uncovered} effectiveDate={form.effective_date} />
            </Card>

            <Card
                title="Ajustes generales"
                description="Aplican a todos los tipos de curso, salvo a los que tengan una regla abajo.">
                <SubHeading>Captura y presentación</SubHeading>
                <FormatFields settings={form.general} onChange={patchGeneral} />
                <SubHeading>Escala</SubHeading>
                <ScaleFields settings={form.general} onChange={patchGeneral} />
                <SubHeading>Redondeo</SubHeading>
                <RoundingFields settings={form.general} onChange={patchGeneral} />
                <SubHeading>Letras</SubHeading>
                {lettersNeeded ? (
                    <>
                        {!usesLetters(form.general) && (
                            <p className="text-base-content/60 mb-2 text-sm">
                                Las usan las reglas que capturan o muestran letras sin definir las suyas.
                            </p>
                        )}
                        <LetterScaleEditor
                            rows={form.general.letter_scale}
                            onChange={(letter_scale) => patchGeneral({ letter_scale })}
                            captures={lettersUsers.some((settings) => settings.capture_format === "LETTER")}
                            shows={
                                lettersUsers.some((settings) => settings.display_format !== "NUMERIC") ||
                                form.term_rules.some((rule) => rule.groups.includes("display"))
                            }
                        />
                    </>
                ) : (
                    <p className="text-base-content/60 text-sm">
                        No se usan: se captura y se muestra con números. Para usar letras, elige capturar o mostrar con
                        letra.
                    </p>
                )}
                <SubHeading>Marcas especiales</SubHeading>
                <SpecialMarksEditor
                    rows={form.general.special_marks}
                    onChange={(special_marks) => patchGeneral({ special_marks })}
                />
            </Card>

            <Card
                title="Reglas por tipo de curso"
                description="Para los tipos cuyos ajustes difieren de los generales (por ejemplo, registros de 0 a 2). Sin reglas, todos usan los generales.">
                <div className="space-y-4">
                    {form.type_rules.map((rule) => (
                        <TypeRuleCard
                            key={rule.id}
                            rule={rule}
                            general={form.general}
                            taken={takenTypes(form.type_rules, rule, (r) => r.course_types)}
                            onChange={(changed) =>
                                update(
                                    "type_rules",
                                    form.type_rules.map((r) => (r.id === rule.id ? changed : r)),
                                )
                            }
                            onRemove={() =>
                                update(
                                    "type_rules",
                                    form.type_rules.filter((r) => r.id !== rule.id),
                                )
                            }
                        />
                    ))}
                </div>
                <div>
                    <button
                        type="button"
                        className="btn btn-outline btn-sm mt-2"
                        disabled={usedCourseTypes.size >= COURSE_TYPE_OPTIONS.length}
                        onClick={() =>
                            update("type_rules", [
                                ...form.type_rules,
                                {
                                    id: newId(),
                                    course_types: [],
                                    groups: [],
                                    settings: defaultSettings(),
                                } as TypeRuleForm,
                            ])
                        }>
                        <span className="iconify lucide--plus size-4"></span>
                        Agregar regla por tipo de curso
                    </button>
                </div>
            </Card>

            <Card
                title="Reglas por tipo de periodo calculado"
                description="Para la calificación de los periodos que se calculan de sus sub-periodos (por ejemplo, el promedio final): cómo se promedia mientras faltan sub-periodos, su redondeo y cómo se muestra.">
                <div className="space-y-4">
                    {form.term_rules.map((rule) => (
                        <TermRuleCard
                            key={rule.id}
                            rule={rule}
                            general={form.general}
                            taken={takenTypes(form.term_rules, rule, (r) => r.term_types)}
                            onChange={(changed) =>
                                update(
                                    "term_rules",
                                    form.term_rules.map((r) => (r.id === rule.id ? changed : r)),
                                )
                            }
                            onRemove={() =>
                                update(
                                    "term_rules",
                                    form.term_rules.filter((r) => r.id !== rule.id),
                                )
                            }
                        />
                    ))}
                </div>
                <div>
                    <button
                        type="button"
                        className="btn btn-outline btn-sm mt-2"
                        disabled={usedTermTypes.size >= TERM_RULE_TYPE_OPTIONS.length}
                        onClick={() =>
                            update("term_rules", [
                                ...form.term_rules,
                                {
                                    id: newId(),
                                    term_types: [],
                                    average_mode: "TOTAL",
                                    groups: [],
                                    settings: defaultSettings(),
                                } as TermRuleForm,
                            ])
                        }>
                        <span className="iconify lucide--plus size-4"></span>
                        Agregar regla por tipo de periodo
                    </button>
                </div>
            </Card>

            <Card title="Resumen" description="Cómo queda cada tipo con esta configuración.">
                <div className="overflow-x-auto">
                    <table className="table-sm table w-full">
                        <thead>
                            <tr>
                                <th>Tipo</th>
                                <th>Ajustes</th>
                                <th>Cómo queda</th>
                            </tr>
                        </thead>
                        <tbody>
                            {COURSE_TYPE_OPTIONS.map((type) => {
                                const rule = form.type_rules.find((r) => r.course_types.includes(type.value));
                                return (
                                    <tr key={type.value}>
                                        <td className="whitespace-nowrap">{type.label}</td>
                                        <td>
                                            <span
                                                className={`badge badge-sm badge-soft ${rule ? "badge-primary" : "badge-ghost"}`}>
                                                {rule ? "Regla" : "General"}
                                            </span>
                                        </td>
                                        <td className="text-sm">
                                            {describeSettings(mergedSettings(form.general, rule))}
                                        </td>
                                    </tr>
                                );
                            })}
                            {TERM_RULE_TYPE_OPTIONS.map((type) => {
                                const rule = form.term_rules.find((r) => r.term_types.includes(type.value));
                                return (
                                    <tr key={type.value}>
                                        <td className="whitespace-nowrap">Periodo: {type.label.toLowerCase()}</td>
                                        <td>
                                            <span
                                                className={`badge badge-sm badge-soft ${rule ? "badge-primary" : "badge-ghost"}`}>
                                                {rule ? "Regla" : "Como el curso"}
                                            </span>
                                        </td>
                                        <td className="text-sm">
                                            {rule
                                                ? describeTermRule(rule)
                                                : "Promedio total · redondeo y letras del curso"}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Card>

            <ErrorAlert message={saveError} />
            <div className="flex justify-end gap-2">
                <Link href={gradeConfigsListPath(form.academic_stage_id || initialStage)} className="btn btn-ghost">
                    Cancelar
                </Link>
                <button className="btn btn-primary" onClick={save} disabled={saveLoading}>
                    {saveLoading ? (
                        <span className="loading loading-spinner loading-sm"></span>
                    ) : isEdit ? (
                        "Actualizar"
                    ) : (
                        "Guardar"
                    )}
                </button>
            </div>

            <ConfirmModal
                isOpen={confirmUncovered}
                title="Periodos sin configuración"
                message={
                    <>
                        {uncovered.length === 1
                            ? "Un periodo abierto queda"
                            : `${uncovered.length} periodos abiertos quedan`}{" "}
                        sin configuración porque abrieron antes del {formatDate(form.effective_date)}. Sus cursos se
                        seguirán capturando con la escala del plan de estudios y sin límite de decimales. ¿Guardar de
                        todos modos?
                    </>
                }
                confirmLabel="Guardar así"
                onClose={() => setConfirmUncovered(false)}
                onConfirm={() => {
                    setConfirmUncovered(false);
                    handleSave();
                }}
            />
        </div>
    );
}
