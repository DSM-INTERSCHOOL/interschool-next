"use client";

import { ReactNode, useMemo, useState } from "react";

import { AccessModule, Permission } from "@/interfaces/IAccess";

import { KIND_BADGES, matches, sections, targetText } from "../lib";

interface PermissionPickerProps {
    permissions: Permission[];
    modules: AccessModule[];
    selected: Set<number>;
    onChange: (selected: Set<number>) => void;
    disabled?: boolean;
    // what else a chosen permission carries (order, blockable...)
    extra?: (permission: Permission) => ReactNode;
}

// The permissions to choose from: by module and group, searched by label,
// description or key, with what each one lets do in view.
export function PermissionPicker({ permissions, modules, selected, onChange, disabled, extra }: PermissionPickerProps) {
    const [query, setQuery] = useState("");
    const [moduleId, setModuleId] = useState("");
    const [onlySelected, setOnlySelected] = useState(false);
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

    const byKey = useMemo(() => new Map(permissions.map((p) => [p.key, p])), [permissions]);
    const visible = useMemo(
        () =>
            permissions.filter(
                (p) =>
                    (!moduleId || String(p.module_id ?? "") === moduleId) &&
                    (!onlySelected || selected.has(p.id)) &&
                    matches(p, query),
            ),
        [permissions, moduleId, onlySelected, selected, query],
    );
    const groups = useMemo(() => sections(visible), [visible]);
    const searching = query.trim() !== "";

    const toggle = (ids: number[], on: boolean) => {
        const next = new Set(selected);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        onChange(next);
    };
    const flip = (key: string) =>
        setCollapsed((current) => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-2">
                <label className="input input-sm grow sm:max-w-sm">
                    <span className="iconify lucide--search text-base-content/60 size-4"></span>
                    <input
                        type="search"
                        placeholder="Buscar por nombre, descripción o clave"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                </label>
                <select
                    className="select select-sm w-full sm:w-52"
                    value={moduleId}
                    onChange={(e) => setModuleId(e.target.value)}
                    aria-label="Módulo">
                    <option value="">Todos los módulos</option>
                    {modules.map((module) => (
                        <option key={module.id} value={module.id}>
                            {module.name}
                        </option>
                    ))}
                </select>
                <label className="label cursor-pointer gap-2 text-sm">
                    <input
                        type="checkbox"
                        className="toggle toggle-sm toggle-primary"
                        checked={onlySelected}
                        onChange={(e) => setOnlySelected(e.target.checked)}
                    />
                    Solo los asignados
                </label>
                <span className="text-base-content/60 ms-auto text-sm">
                    {selected.size} de {permissions.length} asignados
                </span>
            </div>

            {groups.length === 0 ? (
                <div className="text-base-content/60 py-10 text-center">
                    {permissions.length ? "Ningún permiso coincide con la búsqueda" : "No hay permisos en este portal"}
                </div>
            ) : (
                <div className="flex flex-col gap-3">
                    {groups.map((section) => {
                        const ids = section.permissions.map((p) => p.id);
                        const chosen = ids.filter((id) => selected.has(id)).length;
                        const open = searching || !collapsed.has(section.key);
                        return (
                            <div key={section.key} className="border-base-300 rounded-box border">
                                <div className="bg-base-200/60 flex items-center gap-3 px-3 py-2">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-sm checkbox-primary"
                                        checked={chosen === ids.length}
                                        ref={(el) => {
                                            if (el) el.indeterminate = chosen > 0 && chosen < ids.length;
                                        }}
                                        onChange={(e) => toggle(ids, e.target.checked)}
                                        disabled={disabled}
                                        aria-label={`Todo ${section.group}`}
                                    />
                                    <button
                                        type="button"
                                        className="flex grow items-center gap-2 text-left"
                                        onClick={() => flip(section.key)}>
                                        <span className="text-base-content/60 text-xs uppercase">{section.module}</span>
                                        <span className="font-medium">{section.group}</span>
                                        <span className="badge badge-sm badge-ghost">
                                            {chosen}/{ids.length}
                                        </span>
                                        <span
                                            className={`iconify ms-auto size-4 ${open ? "lucide--chevron-up" : "lucide--chevron-down"}`}></span>
                                    </button>
                                </div>
                                {open && (
                                    <ul className="divide-base-200 divide-y">
                                        {section.permissions.map((permission) => {
                                            const on = selected.has(permission.id);
                                            const badge = KIND_BADGES[permission.kind];
                                            const implied = permission.implies
                                                .map((key) => byKey.get(key)?.label ?? key)
                                                .join(", ");
                                            return (
                                                <li
                                                    key={permission.id}
                                                    className={`flex items-start gap-3 px-3 py-2 ${on ? "bg-primary/5" : ""} ${permission.active ? "" : "opacity-60"}`}>
                                                    <input
                                                        type="checkbox"
                                                        className="checkbox checkbox-sm checkbox-primary mt-0.5"
                                                        checked={on}
                                                        onChange={(e) => toggle([permission.id], e.target.checked)}
                                                        disabled={disabled}
                                                        id={`perm-${permission.id}`}
                                                    />
                                                    <label
                                                        htmlFor={`perm-${permission.id}`}
                                                        className="grow cursor-pointer">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="font-medium">{permission.label}</span>
                                                            {badge && (
                                                                <span
                                                                    className={`badge badge-xs badge-soft ${badge.className}`}>
                                                                    {badge.label}
                                                                </span>
                                                            )}
                                                            {permission.target_type === "LEGACY" && (
                                                                <span className="badge badge-xs badge-ghost">
                                                                    Sistema anterior
                                                                </span>
                                                            )}
                                                            {!permission.active && (
                                                                <span className="badge badge-xs badge-warning">
                                                                    Inactivo
                                                                </span>
                                                            )}
                                                            {permission.requires_setting && (
                                                                <span
                                                                    className="badge badge-xs badge-outline"
                                                                    title="Solo aparece si el portal tiene activada esta opción">
                                                                    requiere {permission.requires_setting}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-base-content/70 text-sm">
                                                            {permission.description || (
                                                                <span className="italic">Sin descripción</span>
                                                            )}
                                                        </div>
                                                        <div className="text-base-content/50 text-xs">
                                                            {permission.key}
                                                            {targetText(permission)
                                                                ? ` · ${targetText(permission)}`
                                                                : ""}
                                                            {implied ? ` · incluye: ${implied}` : ""}
                                                        </div>
                                                    </label>
                                                    {on && extra && <div className="shrink-0">{extra(permission)}</div>}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
