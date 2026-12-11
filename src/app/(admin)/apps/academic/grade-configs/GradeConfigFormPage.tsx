"use client";

import { ReactNode, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";

import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorAlert, SelectField, TextField } from "../components/FormFields";
import { useAcademicOptions, withCurrentValue } from "../hooks/useAcademicOptions";
import { useCampusSelection } from "../hooks/useCampuses";
import { RecalcModal } from "./components/RecalcModal";
import { TermRuleCard, TypeRuleCard, describeTermRule } from "./components/RuleCards";
import { RuleModal } from "./components/RuleModal";
import {
    FormatFields,
    LetterScaleEditor,
    RoundingFields,
    ScaleFields,
    SpecialMarksEditor,
} from "./components/SettingsFields";
import { UncoveredTermsAlert } from "./components/UncoveredTermsAlert";
import { COURSE_TYPE_OPTIONS, TERM_RULE_TYPE_OPTIONS, formatDate, labelOf } from "./constants";
import { configReturnPath, useGradeConfigForm } from "./hooks/useGradeConfigForm";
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

// "2 dic 2026, 15:27" (local time).
const formatDateTime = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
};

interface GradeConfigFormPageProps {
    gradeConfigId?: string;
    initialStage?: string;
    fromId?: string; // create a new version of this config (or copy it for a curriculum)
    curriculumId?: string; // create a config of this curriculum
    courseId?: string; // create a config of this root course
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

type EditingRule =
    | { kind: "type"; type: string; isNew: boolean; rule: TypeRuleForm }
    | { kind: "term"; type: string; isNew: boolean; rule: TermRuleForm };

// Types not in another rule than `own`.
const takenTypes = <R extends { id: number }>(rules: R[], own: R, typesOf: (rule: R) => string[]) =>
    new Set(rules.filter((rule) => rule.id !== own.id).flatMap(typesOf));

export default function GradeConfigFormPage({
    gradeConfigId,
    initialStage,
    fromId,
    curriculumId,
    courseId,
}: GradeConfigFormPageProps) {
    const {
        form,
        setForm,
        setField,
        isEdit,
        isNewVersion,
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
    } = useGradeConfigForm(gradeConfigId, initialStage, fromId, curriculumId, courseId);
    const { stages, programs, modalities, stageLabel, programLabel } = useAcademicOptions();
    const isCourse = !!form.course_id;
    const isPlan = !!form.curriculum_id || isCourse; // a scope of its own, over an inherited config
    const coverage = useStageCoverage(form.academic_stage_id, form.curriculum_id, form.course_id);
    const noun = isCourse ? "curso" : "plan";
    const uncovered = useMemo(
        () => uncoveredTerms(coverage.terms, coverage.configs, form, gradeConfigId, undefined, coverage.plan),
        [coverage.terms, coverage.configs, coverage.plan, form, gradeConfigId],
    );
    // Saving while open terms are left without config asks first (those of a
    // curriculum keep the general one).
    const [confirmUncovered, setConfirmUncovered] = useState(false);
    const [editing, setEditing] = useState<EditingRule | null>(null);
    const [ruleError, setRuleError] = useState<string | null>(null);
    const save = () => (uncovered.length && !isPlan ? setConfirmUncovered(true) : handleSave());

    const stagePrograms = useMemo(
        () => programs.filter((program) => !program.stageKey || program.stageKey === form.academic_stage_id),
        [programs, form.academic_stage_id],
    );
    // The campus (plantel) is asked as the terms' is: only with several
    // campuses and when the stage doesn't say it (each stage in a single
    // campus). Otherwise the config is of every campus (of the stage's).
    const campuses = useCampusSelection();
    const askCampus = campuses.options.length > 1 && !campuses.byStage && !campuses.loading;
    const stageCampuses = useMemo(() => {
        const ids = stages.find((stage) => stage.value === form.academic_stage_id)?.campusIds;
        return withCurrentValue(
            campuses.options.filter((option) => !ids || ids.includes(Number(option.value))),
            form.campus_id,
        );
    }, [campuses.options, stages, form.academic_stage_id, form.campus_id]);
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

    // The rule of a type, edited in a modal from the summary: a copy of the
    // type's rule, or a new one with only that type.
    const openRule = (kind: "type" | "term", type: string) => {
        setRuleError(null);
        if (kind === "type") {
            const rule = form.type_rules.find((r) => r.course_types.includes(type));
            setEditing({
                kind,
                type,
                isNew: !rule,
                rule: rule
                    ? structuredClone(rule)
                    : { id: newId(), course_types: [type], groups: [], settings: defaultSettings() },
            });
        } else {
            const rule = form.term_rules.find((r) => r.term_types.includes(type));
            setEditing({
                kind,
                type,
                isNew: !rule,
                rule: rule
                    ? structuredClone(rule)
                    : {
                          id: newId(),
                          term_types: [type],
                          average_mode: "TOTAL",
                          groups: [],
                          settings: defaultSettings(),
                      },
            });
        }
    };
    const closeRule = () => setEditing(null);
    const applyRule = () => {
        if (!editing) return;
        if (editing.kind === "type") {
            const { rule } = editing;
            if (!rule.course_types.length) return setRuleError("Elige al menos un tipo de curso");
            if (!rule.groups.length)
                return setRuleError("Marca qué ajustes cambia (o cancela para usar los generales)");
            update(
                "type_rules",
                editing.isNew ? [...form.type_rules, rule] : form.type_rules.map((r) => (r.id === rule.id ? rule : r)),
            );
        } else {
            const { rule } = editing;
            if (!rule.term_types.length) return setRuleError("Elige al menos un tipo de periodo");
            update(
                "term_rules",
                editing.isNew ? [...form.term_rules, rule] : form.term_rules.map((r) => (r.id === rule.id ? rule : r)),
            );
        }
        setEditing(null);
    };
    const removeRule = () => {
        if (!editing) return;
        if (editing.kind === "type")
            update(
                "type_rules",
                form.type_rules.filter((r) => r.id !== editing.rule.id),
            );
        else
            update(
                "term_rules",
                form.term_rules.filter((r) => r.id !== editing.rule.id),
            );
        setEditing(null);
    };
    const lettersNeeded = generalLettersNeeded(form);
    const lettersUsers = [form.general, ...form.type_rules.map((rule) => mergedSettings(form.general, rule))].filter(
        usesLetters,
    );
    const scopeLocked = isEdit ? "No se puede modificar; para otro alcance crea otra configuración." : undefined;

    return (
        <div className="space-y-6">
            <ErrorAlert message={error} />
            {copiedFrom && (
                <div className="alert alert-info">
                    <span className="iconify lucide--git-branch size-5"></span>
                    <div>
                        Configuración propia del {noun}, con los ajustes de la configuración{" "}
                        {copiedFrom === "CURRICULUM" ? "del plan de estudios" : "general"} <b>{fromId}</b>. Cambia lo
                        que necesites: al guardar,{" "}
                        {isCourse ? "el curso y sus sub-cursos usarán" : "los cursos del plan usarán"} esta
                        configuración desde la fecha efectiva en lugar de la heredada. Si no guardas, sigue con la
                        heredada.
                    </div>
                </div>
            )}
            {isNewVersion && (
                <div className="alert alert-info">
                    <span className="iconify lucide--copy-plus size-5"></span>
                    <div>
                        Nueva versión con los ajustes de <b>{fromId}</b>. Indica desde qué fecha aplica: los periodos
                        que abran desde ese día la usarán; los anteriores siguen con la versión anterior.
                    </div>
                </div>
            )}

            {isPlan ? (
                <Card
                    title={isCourse ? "Curso y vigencia" : "Plan de estudios y vigencia"}
                    description={
                        isCourse
                            ? "Aplica a esta materia del grupo en su ciclo (y a sus sub-cursos), sobre la configuración del plan y la general, en los periodos que abren desde su fecha efectiva; antes, siguen con la heredada."
                            : "Aplica a los cursos del plan (y a sus sub-cursos), sobre la configuración general, en los periodos que abren desde su fecha efectiva; antes, siguen con la general."
                    }>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <TextField
                            label={isCourse ? "Curso" : "Plan de estudios"}
                            value={
                                isCourse
                                    ? coverage.course
                                        ? `${coverage.course.name} — grupo ${coverage.course.group_id}, ciclo ${coverage.course.academic_year_id}`
                                        : form.course_id
                                    : coverage.curriculum
                                      ? `${coverage.curriculum.curriculum_id} — ${coverage.curriculum.curriculum_name}`
                                      : form.curriculum_id
                            }
                            onChange={() => undefined}
                            disabled
                            hint={
                                isCourse
                                    ? form.course_id
                                    : coverage.curriculum
                                      ? [
                                            stageLabel(coverage.curriculum.academic_stage_id),
                                            coverage.curriculum.academic_program_id &&
                                                programLabel(coverage.curriculum.academic_program_id),
                                        ]
                                            .filter(Boolean)
                                            .join(" · ")
                                      : undefined
                            }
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
                            placeholder={isEdit ? undefined : suggestedKey(form) || `Se genera del ${noun} y la fecha`}
                            disabled={isEdit}
                            hint={isEdit ? "No se puede modificar." : "Opcional: si la dejas vacía se usa la sugerida."}
                        />
                    </div>
                    <UncoveredTermsAlert uncovered={uncovered} effectiveDate={form.effective_date} plan />
                </Card>
            ) : (
                <Card
                    title="Alcance y vigencia"
                    description={`A un curso se le aplica la configuración más específica que coincide con él (nivel${askCampus ? "; la de su plantel antes que la de todos los planteles" : ""}; luego programa, modalidad y grado) y, de ella, la versión con la fecha efectiva más reciente al abrir el periodo que se califica.`}>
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
                        {(askCampus || !!form.campus_id) && (
                            <SelectField
                                label="Plantel"
                                value={form.campus_id}
                                options={stageCampuses}
                                onChange={(value) => setField("campus_id", value)}
                                placeholder="Todos los planteles"
                                disabled={isEdit || !form.academic_stage_id}
                                hint={
                                    isEdit
                                        ? undefined
                                        : "Vacío: todos. La de un plantel aplica a sus grupos sobre la de todos."
                                }
                            />
                        )}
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
            )}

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
                title="Resumen por tipo"
                description="Cómo queda cada tipo de curso y de periodo calculado con esta configuración. Edita un tipo para darle ajustes distintos a los generales (por ejemplo, registros de 0 a 2, o el promedio final con otro redondeo).">
                <div className="overflow-x-auto">
                    <table className="table-sm table w-full">
                        <thead>
                            <tr>
                                <th>Tipo</th>
                                <th>Ajustes</th>
                                <th>Cómo queda</th>
                                <th className="text-right">Editar</th>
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
                                        <td className="text-right">
                                            <button
                                                type="button"
                                                className="btn btn-ghost btn-xs"
                                                title={`Editar los ajustes de ${type.label}`}
                                                onClick={() => openRule("type", type.value)}>
                                                <span className="iconify lucide--pencil size-4"></span>
                                            </button>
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
                                        <td className="text-right">
                                            <button
                                                type="button"
                                                className="btn btn-ghost btn-xs"
                                                title={`Editar los ajustes del periodo ${type.label.toLowerCase()}`}
                                                onClick={() => openRule("term", type.value)}>
                                                <span className="iconify lucide--pencil size-4"></span>
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Card>

            {editing?.kind === "type" && (
                <RuleModal
                    title={`Ajustes de ${labelOf(COURSE_TYPE_OPTIONS, editing.type)}`}
                    description="Marca qué ajustes cambian para este tipo de curso; lo demás sigue los ajustes generales. La regla puede incluir otros tipos con los mismos ajustes."
                    error={ruleError}
                    canRemove={!editing.isNew}
                    removeLabel="Quitar regla (usar los generales)"
                    onRemove={removeRule}
                    onClose={closeRule}
                    onApply={applyRule}>
                    <TypeRuleCard
                        rule={editing.rule}
                        general={form.general}
                        taken={takenTypes(form.type_rules, editing.rule, (r) => r.course_types)}
                        onChange={(rule) => setEditing({ ...editing, rule })}
                    />
                </RuleModal>
            )}
            {editing?.kind === "term" && (
                <RuleModal
                    title={`Ajustes del periodo ${labelOf(TERM_RULE_TYPE_OPTIONS, editing.type).toLowerCase()}`}
                    description="Cómo se calcula la calificación de los periodos de este tipo de sus dependientes mientras faltan calificaciones, su redondeo y cómo se muestra; lo demás, como el curso."
                    error={ruleError}
                    canRemove={!editing.isNew}
                    removeLabel="Quitar regla (como el curso)"
                    onRemove={removeRule}
                    onClose={closeRule}
                    onApply={applyRule}>
                    <TermRuleCard
                        rule={editing.rule}
                        general={form.general}
                        taken={takenTypes(form.term_rules, editing.rule, (r) => r.term_types)}
                        onChange={(rule) => setEditing({ ...editing, rule })}
                    />
                </RuleModal>
            )}

            <ErrorAlert message={saveError} />
            <div className="flex flex-wrap items-center justify-end gap-2">
                {audit && (
                    <div className="text-base-content/60 mr-auto text-xs">
                        <div>
                            Última modificación: {formatDateTime(audit.modified)}
                            {audit.modified_by ? ` por ${audit.modified_by}` : ""}
                        </div>
                        <div>
                            {audit.recalculated
                                ? `Último recálculo: ${formatDateTime(audit.recalculated)}${
                                      audit.recalculated_by ? ` por ${audit.recalculated_by}` : ""
                                  }${audit.recalculated_grades != null ? ` (${audit.recalculated_grades} calificaciones)` : ""}`
                                : "Sus calificaciones no se han recalculado"}
                        </div>
                    </div>
                )}
                {isEdit && (
                    <button
                        className="btn btn-outline"
                        onClick={startRecalc}
                        disabled={saveLoading || !!recalc}
                        title="Recalcula con la configuración guardada las calificaciones calculadas a las que se aplica">
                        <span className="iconify lucide--refresh-cw size-4"></span>
                        Recalcular calificaciones
                    </button>
                )}
                <Link href={configReturnPath(form, initialStage)} className="btn btn-ghost">
                    Cancelar
                </Link>
                <button className="btn btn-primary" onClick={save} disabled={saveLoading}>
                    {saveLoading ? (
                        <span className="loading loading-spinner loading-sm"></span>
                    ) : isEdit ? (
                        "Actualizar"
                    ) : copiedFrom ? (
                        `Guardar configuración del ${noun}`
                    ) : (
                        "Guardar"
                    )}
                </button>
            </div>

            <RecalcModal recalc={recalc} onRecalc={runRecalc} onFinish={finishSave} />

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
