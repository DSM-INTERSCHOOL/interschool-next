"use client";

import { useEffect, useMemo, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { AccessUser, Role } from "@/interfaces/IAccess";
import { getApiErrorMessage } from "@/lib/apiError";
import { getAccessUsers, getRoles, setUserRoles } from "@/services/access.service";

import { ErrorAlert } from "../../academic/components/FormFields";
import { ToolbarSelect } from "../../academic/components/ToolbarSelect";
import { EffectiveModal } from "../components/EffectiveModal";

export default function AccessUsersPage() {
    const [roles, setRoles] = useState<Role[]>([]);
    const [users, setUsers] = useState<AccessUser[]>([]);
    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<AccessUser | null>(null);
    const [chosen, setChosen] = useState<Set<number>>(new Set());
    const [saving, setSaving] = useState(false);
    const [viewing, setViewing] = useState<AccessUser | null>(null);

    const assignable = useMemo(() => roles.filter((r) => !r.system), [roles]);
    const roleName = useMemo(() => new Map(roles.map((r) => [r.id, r.name])), [roles]);

    useEffect(() => {
        getRoles("META")
            .then(setRoles)
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar los roles")));
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            setLoading(true);
            getAccessUsers(search, roleFilter ? Number(roleFilter) : undefined)
                .then(setUsers)
                .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar los usuarios")))
                .finally(() => setLoading(false));
        }, 300);
        return () => clearTimeout(timer);
    }, [search, roleFilter]);

    const save = async () => {
        if (!editing) return;
        setSaving(true);
        try {
            const ids = Array.from(chosen);
            await setUserRoles(editing.person_id, ids);
            setUsers((current) =>
                current.map((u) => (u.person_id === editing.person_id ? { ...u, role_ids: ids } : u)),
            );
            setEditing(null);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudieron guardar los roles"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <PageTitle title="Usuarios y roles" />
            <div className="card bg-base-100 mt-6 shadow-lg">
                <div className="card-body">
                    <div className="mb-4 flex flex-wrap items-end gap-2">
                        <label className="input grow sm:max-w-sm">
                            <span className="iconify lucide--search text-base-content/60 size-4"></span>
                            <input
                                type="search"
                                placeholder="Nombre, usuario o correo"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </label>
                        <ToolbarSelect
                            label="Rol"
                            value={roleFilter}
                            options={assignable.map((r) => ({ value: String(r.id), label: r.name }))}
                            onChange={setRoleFilter}
                            placeholder="Todos"
                        />
                    </div>
                    <ErrorAlert message={error} />
                    {loading && users.length === 0 ? (
                        <LoadingSpinner message="Cargando usuarios..." />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="table-zebra table">
                                <thead>
                                    <tr>
                                        <th>Usuario</th>
                                        <th>Roles</th>
                                        <th className="text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.length === 0 && (
                                        <tr>
                                            <td colSpan={3} className="text-base-content/60 py-10 text-center">
                                                No hay usuarios
                                            </td>
                                        </tr>
                                    )}
                                    {users.map((user) => (
                                        <tr key={user.person_id}>
                                            <td>
                                                <div className="font-medium">
                                                    {user.name || user.person_internal_id}
                                                </div>
                                                <div className="text-base-content/60 text-sm">
                                                    {user.person_internal_id}
                                                    {user.email ? ` · ${user.email}` : ""}
                                                </div>
                                            </td>
                                            <td>
                                                <div className="flex flex-wrap gap-1">
                                                    {user.role_ids.length === 0 && (
                                                        <span className="text-base-content/50 text-sm">Sin roles</span>
                                                    )}
                                                    {user.role_ids.map((id) => (
                                                        <span
                                                            key={id}
                                                            className="badge badge-sm badge-primary badge-soft">
                                                            {roleName.get(id) ?? id}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="text-right whitespace-nowrap">
                                                <button
                                                    className="btn btn-ghost btn-sm"
                                                    onClick={() => setViewing(user)}>
                                                    <span className="iconify lucide--eye size-4"></span>
                                                    Ver menú
                                                </button>
                                                <button
                                                    className="btn btn-ghost btn-sm"
                                                    onClick={() => {
                                                        setEditing(user);
                                                        setChosen(new Set(user.role_ids));
                                                    }}>
                                                    <span className="iconify lucide--user-cog size-4"></span>
                                                    Roles
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {editing && (
                <div className="modal modal-open">
                    <div className="modal-box">
                        <h3 className="text-lg font-bold">Roles de {editing.name || editing.person_internal_id}</h3>
                        <ul className="mt-4 flex max-h-96 flex-col gap-1 overflow-y-auto">
                            {assignable.map((role) => (
                                <li key={role.id}>
                                    <label className="hover:bg-base-200 rounded-box flex cursor-pointer items-start gap-3 p-2">
                                        <input
                                            type="checkbox"
                                            className="checkbox checkbox-sm checkbox-primary mt-0.5"
                                            checked={chosen.has(role.id)}
                                            onChange={(e) => {
                                                const next = new Set(chosen);
                                                if (e.target.checked) next.add(role.id);
                                                else next.delete(role.id);
                                                setChosen(next);
                                            }}
                                        />
                                        <span>
                                            <span className="font-medium">{role.name}</span>
                                            <span className="text-base-content/60 block text-sm">
                                                {role.description || `${role.permissions ?? 0} permisos`}
                                            </span>
                                        </span>
                                    </label>
                                </li>
                            ))}
                        </ul>
                        <div className="modal-action">
                            <button className="btn btn-ghost" onClick={() => setEditing(null)} disabled={saving}>
                                Cancelar
                            </button>
                            <button className="btn btn-primary" onClick={save} disabled={saving}>
                                {saving && <span className="loading loading-spinner loading-sm"></span>}
                                Guardar
                            </button>
                        </div>
                    </div>
                    <div className="modal-backdrop" onClick={() => !saving && setEditing(null)}></div>
                </div>
            )}
            <EffectiveModal
                internalId={viewing?.person_internal_id ?? null}
                name={viewing?.name}
                onClose={() => setViewing(null)}
            />
        </>
    );
}
