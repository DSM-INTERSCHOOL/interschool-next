"use client";

import { ReactNode, useMemo, useState } from "react";

import { PersonInput, PersonRow } from "@/interfaces/IPeople";
import { getApiErrorMessage } from "@/lib/apiError";
import { savePerson } from "@/services/people.service";

import { PeopleCatalogState } from "./usePeopleCatalog";

interface PersonFormModalProps {
    catalog: PeopleCatalogState;
    // the person edited (null: a new one)
    person: PersonRow | null;
    onClose: () => void;
    onSaved: (person: PersonRow) => void;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
    return (
        <section className="border-base-300 rounded-box border p-4">
            <h4 className="font-semibold">{title}</h4>
            {hint && <p className="text-base-content/60 mb-3 text-xs">{hint}</p>}
            {children}
        </section>
    );
}

function Checks({
    options,
    chosen,
    onChange,
    empty,
}: {
    options: { value: number; label: string; hint?: string }[];
    chosen: number[];
    onChange: (values: number[]) => void;
    empty: string;
}) {
    if (options.length === 0) return <p className="text-base-content/60 text-sm">{empty}</p>;
    const toggle = (value: number) =>
        onChange(chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value]);
    return (
        <div className="grid gap-1 sm:grid-cols-2">
            {options.map((option) => (
                <label key={option.value} className="flex cursor-pointer items-start gap-2 py-1">
                    <input
                        type="checkbox"
                        className="checkbox checkbox-sm checkbox-primary mt-0.5"
                        checked={chosen.includes(option.value)}
                        onChange={() => toggle(option.value)}
                    />
                    <span className="text-sm">
                        {option.label}
                        {option.hint && <span className="text-base-content/50 block text-xs">{option.hint}</span>}
                    </span>
                </label>
            ))}
        </div>
    );
}

// A person of a catalog, by sections: what the kind has (meta): its data,
// access (key, status, password), roles, and campuses and stages.
export function PersonFormModal({ catalog, person, onClose, onSaved }: PersonFormModalProps) {
    const { meta, roles, campuses, stages, manyCampuses } = catalog;
    const isNew = person === null;
    const [internalId, setInternalId] = useState(person?.person_internal_id ?? "");
    const [status, setStatus] = useState(person?.status || meta?.statuses[0] || "");
    const [data, setData] = useState<Record<string, string>>(() =>
        Object.fromEntries((meta?.fields ?? []).map((field) => [field.name, String(person?.[field.name] ?? "")])),
    );
    const [password, setPassword] = useState("");
    const [roleIds, setRoleIds] = useState<number[]>(person?.role_ids ?? []);
    const [campusIds, setCampusIds] = useState<number[]>(person?.campus_ids ?? []);
    const [stageIds, setStageIds] = useState<number[]>(person?.stage_ids ?? []);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const scopesCampus = !!meta?.scopes.includes("campus") && manyCampuses;
    const scopesStage = !!meta?.scopes.includes("academic_stage");
    // Campuses and stages are chosen apart (each is its own list in the
    // access scope): every stage is offered, with the campuses it's in.
    const stageOptions = useMemo(
        () =>
            stages.map((stage) => ({
                value: stage.id,
                label: stage.description || stage.academic_stage_key,
                hint: [
                    stage.academic_stage_key,
                    manyCampuses &&
                        (stage.campus_ids?.length
                            ? stage.campus_ids.map((id) => catalog.campusName.get(id) ?? id).join(", ")
                            : "sin plantel ligado"),
                ]
                    .filter(Boolean)
                    .join(" · "),
            })),
        [stages, manyCampuses, catalog.campusName],
    );

    if (!meta) return null;

    const save = async () => {
        const missing = meta.fields.find((field) => field.required && !data[field.name]?.trim());
        if (isNew && !internalId.trim()) return setError("La clave (usuario) es requerida");
        if (missing) return setError(`${missing.label} es requerido`);
        const input: PersonInput = {
            status,
            data: Object.fromEntries(Object.entries(data).map(([name, value]) => [name, value.trim() || null])),
        };
        if (isNew) input.person_internal_id = internalId.trim();
        if (meta.credential && password) input.password = password;
        if (meta.roles) input.role_ids = roleIds;
        if (scopesCampus) input.campus_ids = campusIds;
        if (scopesStage) input.stage_ids = stageIds;
        setSaving(true);
        setError(null);
        try {
            onSaved(await savePerson(meta.kind, input, person?.person_id));
        } catch (err) {
            setError(getApiErrorMessage(err, `No se pudo guardar el ${meta.singular}`));
        } finally {
            setSaving(false);
        }
    };

    const input = (name: string, type: string) => (
        <input
            className="input w-full"
            type={type === "phone" ? "tel" : type}
            value={data[name] ?? ""}
            onChange={(e) => setData((current) => ({ ...current, [name]: e.target.value }))}
        />
    );

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-4xl">
                <h3 className="mb-4 text-lg font-bold">
                    {isNew ? `Nuevo ${meta.singular}` : `${person.name || person.person_internal_id}`}
                </h3>
                {error && <div className="alert alert-error mb-3">{error}</div>}
                <div className="space-y-4">
                    <Section title="Datos">
                        <div className="grid gap-3 md:grid-cols-3">
                            {meta.fields.map((field) => (
                                <label key={field.name} className="form-control">
                                    <span className="label-text mb-1">
                                        {field.label}
                                        {field.required && <span className="text-error"> *</span>}
                                    </span>
                                    {field.type === "select" ? (
                                        <select
                                            className="select w-full"
                                            value={data[field.name] ?? ""}
                                            onChange={(e) =>
                                                setData((current) => ({ ...current, [field.name]: e.target.value }))
                                            }>
                                            <option value="">—</option>
                                            {field.options.map((option) => (
                                                <option key={option}>{option}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        input(field.name, field.type)
                                    )}
                                </label>
                            ))}
                        </div>
                    </Section>

                    <Section
                        title="Acceso"
                        hint={
                            meta.credential
                                ? "La clave es con la que inicia sesión; no se puede cambiar después. La contraseña aplica al inicio de sesión del nuevo modelo."
                                : undefined
                        }>
                        <div className="grid gap-3 md:grid-cols-3">
                            <label className="form-control">
                                <span className="label-text mb-1">
                                    Clave (usuario){isNew && <span className="text-error"> *</span>}
                                </span>
                                <input
                                    className="input w-full font-mono"
                                    value={internalId}
                                    disabled={!isNew}
                                    onChange={(e) => setInternalId(e.target.value)}
                                />
                            </label>
                            <label className="form-control">
                                <span className="label-text mb-1">Estatus</span>
                                <select
                                    className="select w-full"
                                    value={status}
                                    onChange={(e) => setStatus(e.target.value)}>
                                    {meta.statuses.map((option) => (
                                        <option key={option}>{option}</option>
                                    ))}
                                </select>
                            </label>
                            {meta.credential && (
                                <label className="form-control">
                                    <span className="label-text mb-1">
                                        {isNew || !person?.has_credential ? "Contraseña" : "Nueva contraseña"}
                                    </span>
                                    <input
                                        className="input w-full"
                                        type="password"
                                        autoComplete="new-password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                    />
                                    <span className="text-base-content/60 mt-1 text-xs">
                                        {person?.has_credential
                                            ? "Vacía: no cambia."
                                            : "Mínimo 8 caracteres. Sin contraseña no puede entrar con el nuevo modelo."}
                                    </span>
                                </label>
                            )}
                        </div>
                    </Section>

                    {meta.roles && (
                        <Section title="Roles" hint="Los permisos y el menú que tiene.">
                            <Checks
                                options={roles.map((role) => ({
                                    value: role.id,
                                    label: role.name,
                                    hint: role.description ?? undefined,
                                }))}
                                chosen={roleIds}
                                onChange={setRoleIds}
                                empty="No hay roles para asignar."
                            />
                        </Section>
                    )}

                    {scopesCampus && (
                        <Section title="Planteles" hint="Los planteles cuyos datos ve.">
                            <Checks
                                options={campuses.map((campus) => ({
                                    value: campus.id,
                                    label: campus.name || campus.campus_key,
                                    hint: campus.campus_key,
                                }))}
                                chosen={campusIds}
                                onChange={setCampusIds}
                                empty="No hay planteles."
                            />
                        </Section>
                    )}

                    {scopesStage && (
                        <Section
                            title="Niveles"
                            hint={
                                scopesCampus
                                    ? "Los niveles cuyos datos ve; en cada plantel, los suyos que estén en él."
                                    : "Los niveles cuyos datos ve."
                            }>
                            <Checks
                                options={stageOptions}
                                chosen={stageIds}
                                onChange={setStageIds}
                                empty="No hay niveles activos."
                            />
                        </Section>
                    )}
                </div>
                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
                        Cancelar
                    </button>
                    <button className="btn btn-primary" onClick={save} disabled={saving}>
                        {saving && <span className="loading loading-spinner loading-sm"></span>}
                        Guardar
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={() => !saving && onClose()}></div>
        </div>
    );
}
