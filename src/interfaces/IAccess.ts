// Who can do what in each portal (core /schools/{id}/access/...).

export type Portal = "META" | "STUDENT" | "TEACHER";
export type PermissionKind = "MENU" | "SCREEN" | "ACTION";
export type TargetType = "ROUTE" | "LEGACY" | "URL";

export interface AccessModule {
    id: number;
    key: string;
    name: string;
    portal: Portal;
    context: string | null;
    icon: string | null;
    position: number;
    active: boolean;
    groups?: number;
    permissions?: number;
}

export type AccessModuleInput = Omit<AccessModule, "id" | "groups" | "permissions">;

export interface MenuGroup {
    id: number;
    module_id: number;
    parent_id: number | null;
    key: string;
    label: string;
    icon: string | null;
    position: number;
    active: boolean;
    module_name?: string;
    portal?: Portal;
    permissions?: number;
}

export type MenuGroupInput = Omit<MenuGroup, "id" | "module_name" | "portal" | "permissions">;

export interface Permission {
    id: number;
    key: string;
    kind: PermissionKind;
    portal: Portal;
    menu_group_id: number | null;
    label: string;
    description: string | null;
    icon: string | null;
    position: number;
    target_type: TargetType;
    context: string | null;
    namespace: string | null;
    action: string | null;
    target: string | null;
    route: string | null;
    access_type: string | null;
    implies: string[];
    requires_setting: string | null;
    active: boolean;
    group_label?: string | null;
    module_id?: number | null;
    module_name?: string | null;
    roles?: number;
}

export type PermissionInput = Omit<Permission, "id" | "group_label" | "module_id" | "module_name" | "roles">;

export interface Role {
    id: number;
    key: string;
    name: string;
    description: string | null;
    portal: Portal;
    role_type: string | null;
    system: boolean;
    editable: boolean;
    active: boolean;
    permissions?: number;
    users?: number;
}

export type RoleInput = Pick<Role, "key" | "name" | "description" | "portal" | "role_type" | "active">;

export interface RolePermission {
    permission_id: number;
    academic_stage_id?: number | null;
    position?: number | null;
    blockable: boolean;
    active: boolean;
}

export interface RoleWithPermissions extends Omit<Role, "permissions"> {
    permissions: RolePermission[];
}

export interface AccessUser {
    person_id: number;
    person_internal_id: string;
    type: string;
    status: string | null;
    email: string | null;
    name: string;
    role_ids: number[];
}

export interface PersonOverride {
    id: number;
    person_id: number;
    permission_id: number;
    effect: "DENY" | "ALLOW";
    reason: string | null;
    permission_label: string;
    permission_key: string;
    portal: Portal;
    person_name: string;
    person_internal_id: string;
    person_type: string;
}

export interface PortalSetting {
    portal: Portal;
    menu_mode: "GENERAL" | "BY_STAGE";
    enforce_api: boolean;
    flags: Record<string, unknown>;
}

export interface MenuItem {
    id: number;
    key: string;
    label: string;
    description: string | null;
    icon: string | null;
    module: string | null;
    group: string | null;
    target_type: TargetType;
    route: string | null;
    context: string | null;
    namespace: string | null;
    action: string | null;
    position?: number;
}

export interface EffectiveAccess {
    portal: Portal;
    person_id: number;
    person_internal_id: string;
    person_type: string;
    student_id: number | null;
    academic_stage_id: number | null;
    menu_mode: string;
    enforce_api: boolean;
    role_ids: number[];
    keys: string[];
    menu: MenuItem[];
    // the legacy login's list (what the sidebar is built from)
    permisos: Record<string, unknown>[];
}

export const PORTAL_OPTIONS: { value: Portal; label: string }[] = [
    { value: "META", label: "Administración" },
    { value: "STUDENT", label: "Alumnos y familiares" },
    { value: "TEACHER", label: "Profesores" },
];

export const KIND_OPTIONS: { value: PermissionKind; label: string }[] = [
    { value: "MENU", label: "Opción de menú" },
    { value: "SCREEN", label: "Pantalla" },
    { value: "ACTION", label: "Acción" },
];

export const TARGET_OPTIONS: { value: TargetType; label: string }[] = [
    { value: "ROUTE", label: "Pantalla nueva (ruta)" },
    { value: "LEGACY", label: "Sistema anterior" },
    { value: "URL", label: "Enlace externo" },
];

export interface PersonHit {
    person_id: number;
    person_internal_id: string;
    type: string;
    name: string;
}

export const portalLabel = (portal?: string | null) =>
    PORTAL_OPTIONS.find((option) => option.value === portal)?.label ?? portal ?? "";
