"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import {
    AccessModule,
    PORTAL_OPTIONS,
    Permission,
    Portal,
    Role,
    RoleInput,
    RolePermission,
    portalLabel,
} from "@/interfaces/IAccess";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    deleteRole,
    getModules,
    getPermissions,
    getRole,
    getRoles,
    saveRole,
    setRolePermissions,
} from "@/services/access.service";

import { ConfirmModal } from "../../academic/components/ConfirmModal";
import { ErrorAlert } from "../../academic/components/FormFields";
import { PermissionPicker } from "../components/PermissionPicker";
import { normalize } from "../lib";

const EMPTY: RoleInput = { key: "", name: "", description: "", portal: "META", role_type: "", active: true };

const keyFrom = (name: string) =>
    normalize(name)
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
        .toUpperCase()
        .slice(0, 60);

export default function RolesPage() {
    const [portal, setPortal] = useState<Portal>("META");
    const [roles, setRoles] = useState<Role[]>([]);
    const [permissions, setPermissions] = useState<Permission[]>([]);
    const [modules, setModules] = useState<AccessModule[]>([]);
    const [roleSearch, setRoleSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // the role being edited (null: none; id undefined: a new one)
    const [editing, setEditing] = useState<{ id?: number; system: boolean; editable: boolean } | null>(null);
    const [form, setForm] = useState<RoleInput>(EMPTY);
    const [keyTouched, setKeyTouched] = useState(false);
    const [selected, setSelected] = useState<Set<number>>(new Set());
    // what the role had (its order and blockable stay)
    const [stored, setStored] = useState<Map<number, RolePermission>>(new Map());
    const [baseline, setBaseline] = useState("");
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const [toDelete, setToDelete] = useState<Role | null>(null);

    const snapshot = (f: RoleInput, s: Set<number>) => JSON.stringify([f, Array.from(s).sort()]);
    const dirty = editing !== null && snapshot(form, selected) !== baseline;

    const loadRoles = useCallback(async () => {
        setRoles(await getRoles(portal));
    }, [portal]);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        setError(null);
        setEditing(null);
        Promise.all([getRoles(portal), getPermissions({ portal }), getModules(portal)])
            .then(([r, p, m]) => {
                if (!alive) return;
                setRoles(r);
                setPermissions(p);
                setModules(m);
            })
            .catch((err) => alive && setError(getApiErrorMessage(err, "No se pudieron cargar los roles")))
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, [portal]);

    const leave = () => !dirty || window.confirm("Hay cambios sin guardar en el rol. ¿Descartarlos?");

    const open = async (role?: Role) => {
        if (!leave()) return;
        setSaveError(null);
        setSaved(false);
        if (!role) {
            const f = { ...EMPTY, portal };
            setEditing({ system: false, editable: true });
            setForm(f);
            setKeyTouched(false);
            setSelected(new Set());
            setStored(new Map());
            setBaseline(snapshot(f, new Set()));
            return;
        }
        try {
            const detail = await getRole(role.id);
            const general = detail.permissions.filter((p) => p.academic_stage_id == null);
            const f: RoleInput = {
                key: detail.key,
                name: detail.name,
                description: detail.description ?? "",
                portal: detail.portal,
                role_type: detail.role_type ?? "",
                active: detail.active,
            };
            const s = new Set(general.map((p) => p.permission_id));
            setEditing({ id: detail.id, system: detail.system, editable: detail.editable });
            setForm(f);
            setKeyTouched(true);
            setSelected(s);
            setStored(new Map(general.map((p) => [p.permission_id, p])));
            setBaseline(snapshot(f, s));
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo abrir el rol"));
        }
    };

    const save = async () => {
        if (!editing) return;
        setSaving(true);
        setSaveError(null);
        setSaved(false);
        try {
            const role = await saveRole(
                { ...form, description: form.description || null, role_type: form.role_type || null },
                editing.id,
            );
            if (editing.editable) {
                await setRolePermissions(
                    role.id,
                    Array.from(selected).map((id) => ({
                        permission_id: id,
                        position: stored.get(id)?.position ?? null,
                        blockable: stored.get(id)?.blockable ?? false,
                        active: stored.get(id)?.active ?? true,
                    })),
                );
            }
            setEditing({ id: role.id, system: role.system, editable: role.editable });
            setKeyTouched(true);
            setBaseline(snapshot(form, selected));
            setSaved(true);
            await loadRoles();
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "No se pudo guardar el rol"));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        if (!toDelete) return;
        try {
            await deleteRole(toDelete.id);
            if (editing?.id === toDelete.id) setEditing(null);
            await loadRoles();
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo eliminar el rol"));
        } finally {
            setToDelete(null);
        }
    };

    const shownRoles = useMemo(() => {
        const q = normalize(roleSearch);
        return roles.filter((r) => !q || normalize(`${r.name} ${r.key} ${r.description ?? ""}`).includes(q));
    }, [roles, roleSearch]);

    return (
        <>
            <PageTitle title="Roles y permisos" />
            <div className="mt-6 grid gap-4 lg:grid-cols-[320px_1fr]">
                <div className="card bg-base-100 h-fit shadow-lg">
                    <div className="card-body gap-3 p-4">
                        <div role="tablist" className="tabs tabs-box tabs-sm">
                            {PORTAL_OPTIONS.map((option) => (
                                <button
                                    key={option.value}
                                    role="tab"
                                    className={`tab ${portal === option.value ? "tab-active" : ""}`}
                                    onClick={() => leave() && setPortal(option.value)}>
                                    {option.value === "META"
                                        ? "Administración"
                                        : option.value === "STUDENT"
                                          ? "Alumnos"
                                          : "Profesores"}
                                </button>
                            ))}
                        </div>
                        <div className="flex gap-2">
                            <label className="input input-sm grow">
                                <span className="iconify lucide--search text-base-content/60 size-4"></span>
                                <input
                                    type="search"
                                    placeholder="Buscar rol"
                                    value={roleSearch}
                                    onChange={(e) => setRoleSearch(e.target.value)}
                                />
                            </label>
                            {portal === "META" && (
                                <button className="btn btn-primary btn-sm" onClick={() => open()} title="Nuevo rol">
                                    <span className="iconify lucide--plus size-4"></span>
                                </button>
                            )}
                        </div>
                        {loading ? (
                            <LoadingSpinner message="Cargando roles..." />
                        ) : (
                            <ul className="menu w-full p-0">
                                {shownRoles.length === 0 && (
                                    <li className="text-base-content/60 p-3 text-sm">No hay roles</li>
                                )}
                                {shownRoles.map((role) => (
                                    <li key={role.id}>
                                        <button
                                            className={`flex flex-col items-start gap-0 ${editing?.id === role.id ? "menu-active" : ""}`}
                                            onClick={() => open(role)}>
                                            <span className="flex w-full items-center gap-2 font-medium">
                                                {role.name}
                                                {role.system && (
                                                    <span className="badge badge-xs badge-ghost">sistema</span>
                                                )}
                                                {!role.active && (
                                                    <span className="badge badge-xs badge-warning">inactivo</span>
                                                )}
                                            </span>
                                            <span className="text-xs opacity-70">
                                                {role.permissions ?? 0} permisos
                                                {role.portal === "META" ? ` · ${role.users ?? 0} usuarios` : ""}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <ErrorAlert message={error} />
                        {!editing ? (
                            <div className="text-base-content/60 py-16 text-center">
                                <span className="iconify lucide--shield-check mb-2 size-10"></span>
                                <p>
                                    Elige un rol para ver y cambiar sus permisos
                                    {portal === "META" ? ", o crea uno nuevo" : ""}.
                                </p>
                                <p className="mt-1 text-sm">Roles de {portalLabel(portal).toLowerCase()}.</p>
                            </div>
                        ) : (
                            <>
                                <div className="grid gap-3 md:grid-cols-2">
                                    <label className="form-control">
                                        <span className="label-text mb-1">Nombre</span>
                                        <input
                                            className="input input-bordered w-full"
                                            value={form.name}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    name: e.target.value,
                                                    key: keyTouched ? form.key : keyFrom(e.target.value),
                                                })
                                            }
                                            placeholder="Coordinación académica"
                                        />
                                    </label>
                                    <label className="form-control">
                                        <span className="label-text mb-1">Clave</span>
                                        <input
                                            className="input input-bordered w-full font-mono"
                                            value={form.key}
                                            disabled={editing.system}
                                            onChange={(e) => {
                                                setKeyTouched(true);
                                                setForm({ ...form, key: e.target.value.toUpperCase() });
                                            }}
                                        />
                                    </label>
                                    <label className="form-control md:col-span-2">
                                        <span className="label-text mb-1">Descripción</span>
                                        <textarea
                                            className="textarea textarea-bordered w-full"
                                            rows={2}
                                            value={form.description ?? ""}
                                            onChange={(e) => setForm({ ...form, description: e.target.value })}
                                            placeholder="Para quién es este rol y qué hace"
                                        />
                                    </label>
                                    <label className="form-control">
                                        <span className="label-text mb-1">Tipo (etiqueta)</span>
                                        <input
                                            className="input input-bordered w-full"
                                            value={form.role_type ?? ""}
                                            onChange={(e) => setForm({ ...form, role_type: e.target.value })}
                                        />
                                    </label>
                                    <label className="label cursor-pointer justify-start gap-3 self-end pb-3">
                                        <input
                                            type="checkbox"
                                            className="toggle toggle-primary toggle-sm"
                                            checked={form.active}
                                            onChange={(e) => setForm({ ...form, active: e.target.checked })}
                                        />
                                        <span>Activo</span>
                                    </label>
                                </div>

                                <div className="divider my-2">Permisos</div>
                                {!editing.editable && (
                                    <div className="alert alert-info alert-soft mb-2 text-sm">
                                        Los permisos de este rol son fijos (vienen del sistema).
                                    </div>
                                )}
                                {portal === "STUDENT" && (
                                    <div className="alert alert-soft mb-2 text-sm">
                                        Estos son los permisos generales. Para el menú por nivel, el orden y el bloqueo
                                        usa &quot;Menú de alumnos&quot;.
                                    </div>
                                )}
                                <PermissionPicker
                                    permissions={permissions}
                                    modules={modules}
                                    selected={selected}
                                    onChange={setSelected}
                                    disabled={!editing.editable}
                                />

                                <ErrorAlert message={saveError} />
                                <div className="bg-base-100 border-base-200 sticky bottom-0 -mx-6 mt-2 flex flex-wrap items-center gap-2 border-t px-6 py-3">
                                    <span className="text-sm">
                                        {dirty ? (
                                            <span className="text-warning">Cambios sin guardar</span>
                                        ) : saved ? (
                                            <span className="text-success">Guardado</span>
                                        ) : null}
                                    </span>
                                    <span className="text-base-content/60 text-sm">{selected.size} permisos</span>
                                    <div className="ms-auto flex gap-2">
                                        {editing.id && !editing.system && (
                                            <button
                                                className="btn btn-ghost btn-error"
                                                onClick={() => {
                                                    const role = roles.find((r) => r.id === editing.id);
                                                    if (role) setToDelete(role);
                                                }}>
                                                Eliminar
                                            </button>
                                        )}
                                        <button className="btn btn-primary" onClick={save} disabled={saving || !dirty}>
                                            {saving && <span className="loading loading-spinner loading-sm"></span>}
                                            Guardar
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>
            <ConfirmModal
                isOpen={toDelete !== null}
                title="Eliminar rol"
                message={
                    <>
                        Se eliminará el rol <b>{toDelete?.name}</b>
                        {toDelete?.users ? ` y se quitará a sus ${toDelete.users} usuario(s)` : ""}.
                    </>
                }
                onClose={() => setToDelete(null)}
                onConfirm={remove}
            />
        </>
    );
}
