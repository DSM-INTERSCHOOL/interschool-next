import { Permission } from "@/interfaces/IAccess";

// "Calificación" finds "calificacion" and the other way round.
export const normalize = (text: string | null | undefined) =>
    (text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const matches = (permission: Permission, query: string) => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const haystack = normalize(
        [
            permission.label,
            permission.description,
            permission.key,
            permission.group_label,
            permission.module_name,
            permission.route,
            permission.action,
        ].join(" "),
    );
    return words.every((word) => haystack.includes(word));
};

export interface PermissionSection {
    key: string;
    module: string;
    group: string;
    permissions: Permission[];
}

// By module and group, in the order the catalog gives (it comes sorted).
export const sections = (permissions: Permission[]): PermissionSection[] => {
    const found = new Map<string, PermissionSection>();
    for (const permission of permissions) {
        const moduleName = permission.module_name ?? "Sin módulo";
        const group = permission.group_label ?? (permission.kind === "ACTION" ? "Acciones" : "Sin grupo");
        const key = `${moduleName}|${group}`;
        if (!found.has(key)) found.set(key, { key, module: moduleName, group, permissions: [] });
        found.get(key)!.permissions.push(permission);
    }
    return Array.from(found.values());
};

export const KIND_BADGES: Record<string, { label: string; className: string }> = {
    MENU: { label: "Menú", className: "badge-primary" },
    SCREEN: { label: "Pantalla", className: "badge-info" },
    ACTION: { label: "Acción", className: "badge-secondary" },
};

export const targetText = (permission: Permission) =>
    permission.target_type === "ROUTE"
        ? permission.route
        : permission.target_type === "LEGACY"
          ? "/" + [permission.context, permission.namespace, permission.action].filter(Boolean).join("/")
          : permission.action;
