"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import {
    AccessModule,
    AccessModuleInput,
    KIND_OPTIONS,
    MenuGroup,
    MenuGroupInput,
    PORTAL_OPTIONS,
    Permission,
    PermissionInput,
    Portal,
    TARGET_OPTIONS,
} from "@/interfaces/IAccess";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    deleteMenuGroup,
    deleteModule,
    deletePermission,
    getMenuGroups,
    getModules,
    getPermissions,
    saveMenuGroup,
    saveModule,
    savePermission,
} from "@/services/access.service";

import { ConfirmModal } from "../../academic/components/ConfirmModal";
import { ErrorAlert } from "../../academic/components/FormFields";
import { ToolbarSelect } from "../../academic/components/ToolbarSelect";
import { Field, FormModal } from "../components/FormModal";
import { KIND_BADGES, matches, targetText } from "../lib";

type Tab = "permissions" | "groups" | "modules";

const NEW_PERMISSION = (portal: Portal): PermissionInput => ({
    key: "",
    kind: "MENU",
    portal,
    menu_group_id: null,
    label: "",
    description: "",
    icon: "",
    position: 0,
    target_type: "ROUTE",
    context: "",
    namespace: "",
    action: "",
    target: "",
    route: "",
    access_type: "",
    implies: [],
    requires_setting: "",
    active: true,
});

export default function AccessCatalogPage() {
    const [tab, setTab] = useState<Tab>("permissions");
    const [portal, setPortal] = useState<Portal>("META");
    const [modules, setModules] = useState<AccessModule[]>([]);
    const [groups, setGroups] = useState<MenuGroup[]>([]);
    const [permissions, setPermissions] = useState<Permission[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [moduleFilter, setModuleFilter] = useState("");
    const [kindFilter, setKindFilter] = useState("");

    // the form open (one at a time)
    const [permissionForm, setPermissionForm] = useState<{ id?: number; data: PermissionInput } | null>(null);
    const [groupForm, setGroupForm] = useState<{ id?: number; data: MenuGroupInput } | null>(null);
    const [moduleForm, setModuleForm] = useState<{ id?: number; data: AccessModuleInput } | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [toDelete, setToDelete] = useState<{ kind: Tab; id: number; label: string; used?: number } | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [m, g, p] = await Promise.all([getModules(portal), getMenuGroups(), getPermissions({ portal })]);
            setModules(m);
            setGroups(g.filter((group) => group.portal === portal));
            setPermissions(p);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo cargar el catálogo"));
        } finally {
            setLoading(false);
        }
    }, [portal]);

    useEffect(() => {
        load();
    }, [load]);

    const shown = useMemo(
        () =>
            permissions.filter(
                (p) =>
                    (!moduleFilter || String(p.module_id ?? "") === moduleFilter) &&
                    (!kindFilter || p.kind === kindFilter) &&
                    matches(p, query),
            ),
        [permissions, moduleFilter, kindFilter, query],
    );
    const moduleOptions = modules.map((m) => ({ value: String(m.id), label: m.name }));
    const groupOptions = groups.map((g) => ({ value: String(g.id), label: `${g.module_name} › ${g.label}` }));

    const run = async (action: () => Promise<unknown>, close: () => void) => {
        setSaving(true);
        setFormError(null);
        try {
            await action();
            close();
            await load();
        } catch (err) {
            setFormError(getApiErrorMessage(err, "No se pudo guardar"));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        if (!toDelete) return;
        try {
            if (toDelete.kind === "permissions") await deletePermission(toDelete.id, true);
            if (toDelete.kind === "groups") await deleteMenuGroup(toDelete.id);
            if (toDelete.kind === "modules") await deleteModule(toDelete.id);
            await load();
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo eliminar"));
        } finally {
            setToDelete(null);
        }
    };

    const p = permissionForm?.data;
    const setP = (patch: Partial<PermissionInput>) =>
        permissionForm && setPermissionForm({ ...permissionForm, data: { ...permissionForm.data, ...patch } });

    return (
        <>
            <PageTitle title="Catálogo de permisos" />
            <div className="card bg-base-100 mt-6 shadow-lg">
                <div className="card-body">
                    <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
                        <div role="tablist" className="tabs tabs-box tabs-sm">
                            {(
                                [
                                    ["permissions", "Permisos"],
                                    ["groups", "Grupos de menú"],
                                    ["modules", "Módulos"],
                                ] as [Tab, string][]
                            ).map(([value, label]) => (
                                <button
                                    key={value}
                                    role="tab"
                                    className={`tab ${tab === value ? "tab-active" : ""}`}
                                    onClick={() => setTab(value)}>
                                    {label}
                                </button>
                            ))}
                        </div>
                        <ToolbarSelect
                            label="Portal"
                            value={portal}
                            options={PORTAL_OPTIONS}
                            onChange={(value) => value && setPortal(value as Portal)}
                            placeholder="Portal"
                        />
                    </div>
                    <ErrorAlert message={error} />

                    {loading ? (
                        <LoadingSpinner message="Cargando..." />
                    ) : tab === "permissions" ? (
                        <>
                            <div className="mb-3 flex flex-wrap items-end gap-2">
                                <label className="input input-sm grow sm:max-w-sm">
                                    <span className="iconify lucide--search text-base-content/60 size-4"></span>
                                    <input
                                        type="search"
                                        placeholder="Buscar por nombre, descripción o clave"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                    />
                                </label>
                                <ToolbarSelect
                                    label="Módulo"
                                    value={moduleFilter}
                                    options={moduleOptions}
                                    onChange={setModuleFilter}
                                    placeholder="Todos"
                                />
                                <ToolbarSelect
                                    label="Tipo"
                                    value={kindFilter}
                                    options={KIND_OPTIONS}
                                    onChange={setKindFilter}
                                    placeholder="Todos"
                                />
                                <button
                                    className="btn btn-primary btn-sm ms-auto"
                                    onClick={() => {
                                        setFormError(null);
                                        setPermissionForm({ data: NEW_PERMISSION(portal) });
                                    }}>
                                    <span className="iconify lucide--plus size-4"></span>
                                    Nuevo permiso
                                </button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="table-zebra table-sm table">
                                    <thead>
                                        <tr>
                                            <th>Permiso</th>
                                            <th>Módulo › grupo</th>
                                            <th>Destino</th>
                                            <th>Roles</th>
                                            <th className="text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {shown.length === 0 && (
                                            <tr>
                                                <td colSpan={5} className="text-base-content/60 py-10 text-center">
                                                    Ningún permiso
                                                </td>
                                            </tr>
                                        )}
                                        {shown.map((permission) => (
                                            <tr key={permission.id} className={permission.active ? "" : "opacity-60"}>
                                                <td className="min-w-64">
                                                    <div className="flex items-center gap-2 font-medium">
                                                        {permission.label}
                                                        <span
                                                            className={`badge badge-xs badge-soft ${KIND_BADGES[permission.kind]?.className}`}>
                                                            {KIND_BADGES[permission.kind]?.label}
                                                        </span>
                                                    </div>
                                                    <div className="text-base-content/70 text-sm">
                                                        {permission.description}
                                                    </div>
                                                    <div className="text-base-content/50 font-mono text-xs">
                                                        {permission.key}
                                                    </div>
                                                </td>
                                                <td className="text-sm">
                                                    {permission.module_name
                                                        ? `${permission.module_name} › ${permission.group_label}`
                                                        : "—"}
                                                </td>
                                                <td
                                                    className="max-w-56 truncate text-xs"
                                                    title={targetText(permission) ?? ""}>
                                                    {targetText(permission) ?? "—"}
                                                </td>
                                                <td>{permission.roles ?? 0}</td>
                                                <td className="text-right whitespace-nowrap">
                                                    <button
                                                        className="btn btn-ghost btn-xs"
                                                        onClick={() => {
                                                            setFormError(null);
                                                            const {
                                                                id,
                                                                group_label,
                                                                module_id,
                                                                module_name,
                                                                roles,
                                                                ...data
                                                            } = permission;
                                                            void group_label;
                                                            void module_id;
                                                            void module_name;
                                                            void roles;
                                                            setPermissionForm({ id, data });
                                                        }}>
                                                        Editar
                                                    </button>
                                                    <button
                                                        className="btn btn-ghost btn-xs text-error"
                                                        onClick={() =>
                                                            setToDelete({
                                                                kind: "permissions",
                                                                id: permission.id,
                                                                label: permission.label,
                                                                used: permission.roles,
                                                            })
                                                        }>
                                                        Eliminar
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : tab === "groups" ? (
                        <>
                            <div className="mb-3 flex justify-end">
                                <button
                                    className="btn btn-primary btn-sm"
                                    disabled={!modules.length}
                                    onClick={() => {
                                        setFormError(null);
                                        setGroupForm({
                                            data: {
                                                module_id: modules[0]?.id,
                                                parent_id: null,
                                                key: "",
                                                label: "",
                                                icon: "",
                                                position: 0,
                                                active: true,
                                            },
                                        });
                                    }}>
                                    <span className="iconify lucide--plus size-4"></span>
                                    Nuevo grupo
                                </button>
                            </div>
                            <table className="table-zebra table-sm table">
                                <thead>
                                    <tr>
                                        <th>Grupo</th>
                                        <th>Módulo</th>
                                        <th>Orden</th>
                                        <th>Permisos</th>
                                        <th className="text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {groups.map((group) => (
                                        <tr key={group.id} className={group.active ? "" : "opacity-60"}>
                                            <td>
                                                <div className="font-medium">{group.label}</div>
                                                <div className="text-base-content/50 font-mono text-xs">
                                                    {group.key}
                                                </div>
                                            </td>
                                            <td>{group.module_name}</td>
                                            <td>{group.position}</td>
                                            <td>{group.permissions ?? 0}</td>
                                            <td className="text-right whitespace-nowrap">
                                                <button
                                                    className="btn btn-ghost btn-xs"
                                                    onClick={() => {
                                                        setFormError(null);
                                                        setGroupForm({
                                                            id: group.id,
                                                            data: {
                                                                module_id: group.module_id,
                                                                parent_id: group.parent_id,
                                                                key: group.key,
                                                                label: group.label,
                                                                icon: group.icon ?? "",
                                                                position: group.position,
                                                                active: group.active,
                                                            },
                                                        });
                                                    }}>
                                                    Editar
                                                </button>
                                                <button
                                                    className="btn btn-ghost btn-xs text-error"
                                                    onClick={() =>
                                                        setToDelete({
                                                            kind: "groups",
                                                            id: group.id,
                                                            label: group.label,
                                                        })
                                                    }>
                                                    Eliminar
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    ) : (
                        <>
                            <div className="mb-3 flex justify-end">
                                <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => {
                                        setFormError(null);
                                        setModuleForm({
                                            data: {
                                                key: "",
                                                name: "",
                                                portal,
                                                context: "",
                                                icon: "",
                                                position: 0,
                                                active: true,
                                            },
                                        });
                                    }}>
                                    <span className="iconify lucide--plus size-4"></span>
                                    Nuevo módulo
                                </button>
                            </div>
                            <table className="table-zebra table-sm table">
                                <thead>
                                    <tr>
                                        <th>Módulo</th>
                                        <th>Orden</th>
                                        <th>Grupos</th>
                                        <th>Permisos</th>
                                        <th className="text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {modules.map((module) => (
                                        <tr key={module.id} className={module.active ? "" : "opacity-60"}>
                                            <td>
                                                <div className="font-medium">{module.name}</div>
                                                <div className="text-base-content/50 font-mono text-xs">
                                                    {module.key}
                                                </div>
                                            </td>
                                            <td>{module.position}</td>
                                            <td>{module.groups ?? 0}</td>
                                            <td>{module.permissions ?? 0}</td>
                                            <td className="text-right whitespace-nowrap">
                                                <button
                                                    className="btn btn-ghost btn-xs"
                                                    onClick={() => {
                                                        setFormError(null);
                                                        setModuleForm({
                                                            id: module.id,
                                                            data: {
                                                                key: module.key,
                                                                name: module.name,
                                                                portal: module.portal,
                                                                context: module.context ?? "",
                                                                icon: module.icon ?? "",
                                                                position: module.position,
                                                                active: module.active,
                                                            },
                                                        });
                                                    }}>
                                                    Editar
                                                </button>
                                                <button
                                                    className="btn btn-ghost btn-xs text-error"
                                                    onClick={() =>
                                                        setToDelete({
                                                            kind: "modules",
                                                            id: module.id,
                                                            label: module.name,
                                                        })
                                                    }>
                                                    Eliminar
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    )}
                </div>
            </div>

            {/* permission */}
            <FormModal
                open={!!permissionForm}
                wide
                title={permissionForm?.id ? "Editar permiso" : "Nuevo permiso"}
                error={formError}
                saving={saving}
                onClose={() => setPermissionForm(null)}
                onSave={() =>
                    permissionForm &&
                    run(
                        () => savePermission(permissionForm.data, permissionForm.id),
                        () => setPermissionForm(null),
                    )
                }>
                {p && (
                    <>
                        <Field label="Nombre (etiqueta del menú)">
                            <input
                                className="input input-bordered w-full"
                                value={p.label}
                                onChange={(e) => setP({ label: e.target.value })}
                            />
                        </Field>
                        <Field label="Clave" hint="La que piden las APIs, p. ej. academic.grades">
                            <input
                                className="input input-bordered w-full font-mono"
                                value={p.key}
                                onChange={(e) => setP({ key: e.target.value })}
                            />
                        </Field>
                        <Field label="Descripción" hint="Se muestra al editar un rol: qué permite hacer" wide>
                            <textarea
                                className="textarea textarea-bordered w-full"
                                rows={2}
                                value={p.description ?? ""}
                                onChange={(e) => setP({ description: e.target.value })}
                            />
                        </Field>
                        <Field label="Tipo">
                            <select
                                className="select select-bordered w-full"
                                value={p.kind}
                                onChange={(e) => setP({ kind: e.target.value as PermissionInput["kind"] })}>
                                {KIND_OPTIONS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Grupo de menú">
                            <select
                                className="select select-bordered w-full"
                                value={p.menu_group_id ?? ""}
                                onChange={(e) =>
                                    setP({ menu_group_id: e.target.value ? Number(e.target.value) : null })
                                }>
                                <option value="">Sin grupo</option>
                                {groupOptions.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Destino">
                            <select
                                className="select select-bordered w-full"
                                value={p.target_type}
                                onChange={(e) =>
                                    setP({ target_type: e.target.value as PermissionInput["target_type"] })
                                }>
                                {TARGET_OPTIONS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Orden">
                            <input
                                type="number"
                                className="input input-bordered w-full"
                                value={p.position}
                                onChange={(e) => setP({ position: Number(e.target.value) || 0 })}
                            />
                        </Field>
                        {p.target_type === "ROUTE" && (
                            <Field label="Ruta" hint="/apps/academic/grades" wide>
                                <input
                                    className="input input-bordered w-full"
                                    value={p.route ?? ""}
                                    onChange={(e) => setP({ route: e.target.value })}
                                />
                            </Field>
                        )}
                        {p.target_type === "LEGACY" && (
                            <>
                                <Field label="Contexto" hint="ISMeta, ISAlumno, ISProfesor">
                                    <input
                                        className="input input-bordered w-full"
                                        value={p.context ?? ""}
                                        onChange={(e) => setP({ context: e.target.value })}
                                    />
                                </Field>
                                <Field label="Namespace">
                                    <input
                                        className="input input-bordered w-full"
                                        value={p.namespace ?? ""}
                                        onChange={(e) => setP({ namespace: e.target.value })}
                                    />
                                </Field>
                                <Field label="Acción">
                                    <input
                                        className="input input-bordered w-full"
                                        value={p.action ?? ""}
                                        onChange={(e) => setP({ action: e.target.value })}
                                    />
                                </Field>
                                <Field label="Marco (target)">
                                    <input
                                        className="input input-bordered w-full"
                                        value={p.target ?? ""}
                                        onChange={(e) => setP({ target: e.target.value })}
                                    />
                                </Field>
                            </>
                        )}
                        {p.target_type === "URL" && (
                            <Field label="Enlace" hint="https://..." wide>
                                <input
                                    className="input input-bordered w-full"
                                    value={p.action ?? ""}
                                    onChange={(e) => setP({ action: e.target.value })}
                                />
                            </Field>
                        )}
                        <Field
                            label="Incluye (claves)"
                            hint="Separadas por coma: las acciones que la pantalla necesita"
                            wide>
                            <input
                                className="input input-bordered w-full font-mono"
                                value={p.implies.join(", ")}
                                onChange={(e) =>
                                    setP({
                                        implies: e.target.value
                                            .split(",")
                                            .map((s) => s.trim())
                                            .filter(Boolean),
                                    })
                                }
                            />
                        </Field>
                        <Field label="Requiere opción del portal" hint="Solo aparece si el portal la tiene activada">
                            <input
                                className="input input-bordered w-full font-mono"
                                value={p.requires_setting ?? ""}
                                onChange={(e) => setP({ requires_setting: e.target.value })}
                            />
                        </Field>
                        <Field label="Tipo de acceso (etiqueta)">
                            <input
                                className="input input-bordered w-full"
                                value={p.access_type ?? ""}
                                onChange={(e) => setP({ access_type: e.target.value })}
                            />
                        </Field>
                        <label className="label cursor-pointer justify-start gap-3">
                            <input
                                type="checkbox"
                                className="toggle toggle-primary toggle-sm"
                                checked={p.active}
                                onChange={(e) => setP({ active: e.target.checked })}
                            />
                            Activo
                        </label>
                    </>
                )}
            </FormModal>

            {/* group */}
            <FormModal
                open={!!groupForm}
                title={groupForm?.id ? "Editar grupo" : "Nuevo grupo"}
                error={formError}
                saving={saving}
                onClose={() => setGroupForm(null)}
                onSave={() =>
                    groupForm &&
                    run(
                        () => saveMenuGroup(groupForm.data, groupForm.id),
                        () => setGroupForm(null),
                    )
                }>
                {groupForm && (
                    <>
                        <Field label="Etiqueta">
                            <input
                                className="input input-bordered w-full"
                                value={groupForm.data.label}
                                onChange={(e) =>
                                    setGroupForm({ ...groupForm, data: { ...groupForm.data, label: e.target.value } })
                                }
                            />
                        </Field>
                        <Field label="Clave">
                            <input
                                className="input input-bordered w-full font-mono"
                                value={groupForm.data.key}
                                onChange={(e) =>
                                    setGroupForm({ ...groupForm, data: { ...groupForm.data, key: e.target.value } })
                                }
                            />
                        </Field>
                        <Field label="Módulo">
                            <select
                                className="select select-bordered w-full"
                                value={groupForm.data.module_id}
                                onChange={(e) =>
                                    setGroupForm({
                                        ...groupForm,
                                        data: { ...groupForm.data, module_id: Number(e.target.value), parent_id: null },
                                    })
                                }>
                                {moduleOptions.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Dentro de">
                            <select
                                className="select select-bordered w-full"
                                value={groupForm.data.parent_id ?? ""}
                                onChange={(e) =>
                                    setGroupForm({
                                        ...groupForm,
                                        data: {
                                            ...groupForm.data,
                                            parent_id: e.target.value ? Number(e.target.value) : null,
                                        },
                                    })
                                }>
                                <option value="">(primer nivel)</option>
                                {groups
                                    .filter((g) => g.module_id === groupForm.data.module_id && g.id !== groupForm.id)
                                    .map((g) => (
                                        <option key={g.id} value={g.id}>
                                            {g.label}
                                        </option>
                                    ))}
                            </select>
                        </Field>
                        <Field label="Orden">
                            <input
                                type="number"
                                className="input input-bordered w-full"
                                value={groupForm.data.position}
                                onChange={(e) =>
                                    setGroupForm({
                                        ...groupForm,
                                        data: { ...groupForm.data, position: Number(e.target.value) || 0 },
                                    })
                                }
                            />
                        </Field>
                        <label className="label cursor-pointer justify-start gap-3">
                            <input
                                type="checkbox"
                                className="toggle toggle-primary toggle-sm"
                                checked={groupForm.data.active}
                                onChange={(e) =>
                                    setGroupForm({
                                        ...groupForm,
                                        data: { ...groupForm.data, active: e.target.checked },
                                    })
                                }
                            />
                            Activo
                        </label>
                    </>
                )}
            </FormModal>

            {/* module */}
            <FormModal
                open={!!moduleForm}
                title={moduleForm?.id ? "Editar módulo" : "Nuevo módulo"}
                error={formError}
                saving={saving}
                onClose={() => setModuleForm(null)}
                onSave={() =>
                    moduleForm &&
                    run(
                        () => saveModule(moduleForm.data, moduleForm.id),
                        () => setModuleForm(null),
                    )
                }>
                {moduleForm && (
                    <>
                        <Field label="Nombre">
                            <input
                                className="input input-bordered w-full"
                                value={moduleForm.data.name}
                                onChange={(e) =>
                                    setModuleForm({ ...moduleForm, data: { ...moduleForm.data, name: e.target.value } })
                                }
                            />
                        </Field>
                        <Field label="Clave">
                            <input
                                className="input input-bordered w-full font-mono"
                                value={moduleForm.data.key}
                                onChange={(e) =>
                                    setModuleForm({ ...moduleForm, data: { ...moduleForm.data, key: e.target.value } })
                                }
                            />
                        </Field>
                        <Field label="Contexto (sistema anterior)">
                            <input
                                className="input input-bordered w-full"
                                value={moduleForm.data.context ?? ""}
                                onChange={(e) =>
                                    setModuleForm({
                                        ...moduleForm,
                                        data: { ...moduleForm.data, context: e.target.value },
                                    })
                                }
                            />
                        </Field>
                        <Field label="Orden">
                            <input
                                type="number"
                                className="input input-bordered w-full"
                                value={moduleForm.data.position}
                                onChange={(e) =>
                                    setModuleForm({
                                        ...moduleForm,
                                        data: { ...moduleForm.data, position: Number(e.target.value) || 0 },
                                    })
                                }
                            />
                        </Field>
                        <label className="label cursor-pointer justify-start gap-3">
                            <input
                                type="checkbox"
                                className="toggle toggle-primary toggle-sm"
                                checked={moduleForm.data.active}
                                onChange={(e) =>
                                    setModuleForm({
                                        ...moduleForm,
                                        data: { ...moduleForm.data, active: e.target.checked },
                                    })
                                }
                            />
                            Activo
                        </label>
                    </>
                )}
            </FormModal>

            <ConfirmModal
                isOpen={toDelete !== null}
                title="Eliminar"
                message={
                    <>
                        Se eliminará <b>{toDelete?.label}</b>
                        {toDelete?.used ? `; se quitará de ${toDelete.used} rol(es)` : ""}. Si solo quieres ocultarlo,
                        desactívalo.
                    </>
                }
                onClose={() => setToDelete(null)}
                onConfirm={remove}
            />
        </>
    );
}
