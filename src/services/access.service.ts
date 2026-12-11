import {
    AccessModule,
    AccessModuleInput,
    AccessUser,
    EffectiveAccess,
    MenuGroup,
    MenuGroupInput,
    MenuItem,
    Permission,
    PermissionInput,
    PersonHit,
    PersonOverride,
    PortalSetting,
    Role,
    RoleInput,
    RolePermission,
    RoleWithPermissions,
} from "@/interfaces/IAccess";
import { getOrgConfig } from "@/lib/orgConfig";

import api from "./api";

// Who can do what (core: /schools/{id}/access/...). The login doesn't
// change: /access/me answers, with the same token, the menu these
// catalogs give.

const base = () => `/${getOrgConfig().schoolId}/access`;
const clean = (params: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""));

// ---- the person
export const getMyAccess = async (portal?: string, studentId?: number): Promise<EffectiveAccess> =>
    (await api.get<EffectiveAccess>(`${base()}/me`, { params: clean({ portal, student_id: studentId }) })).data;

export const getPersonAccess = async (internalId: string, portal?: string): Promise<EffectiveAccess> =>
    (
        await api.get<EffectiveAccess>(`${base()}/people/${encodeURIComponent(internalId)}/effective`, {
            params: clean({ portal }),
        })
    ).data;

export const getMyToolbar = async (): Promise<MenuItem[]> => (await api.get<MenuItem[]>(`${base()}/me/toolbar`)).data;

export const setMyToolbar = async (items: { permission_id: number; position: number }[]): Promise<MenuItem[]> =>
    (await api.put<MenuItem[]>(`${base()}/me/toolbar`, { portal: "META", items })).data;

// ---- modules
export const getModules = async (portal?: string): Promise<AccessModule[]> =>
    (await api.get<AccessModule[]>(`${base()}/modules`, { params: clean({ portal }) })).data;
export const saveModule = async (data: AccessModuleInput, id?: number): Promise<AccessModule> =>
    id
        ? (await api.put<AccessModule>(`${base()}/modules/${id}`, data)).data
        : (await api.post<AccessModule>(`${base()}/modules`, data)).data;
export const deleteModule = async (id: number) => api.delete(`${base()}/modules/${id}`);

// ---- menu groups
export const getMenuGroups = async (moduleId?: number): Promise<MenuGroup[]> =>
    (await api.get<MenuGroup[]>(`${base()}/menu-groups`, { params: clean({ module_id: moduleId }) })).data;
export const saveMenuGroup = async (data: MenuGroupInput, id?: number): Promise<MenuGroup> =>
    id
        ? (await api.put<MenuGroup>(`${base()}/menu-groups/${id}`, data)).data
        : (await api.post<MenuGroup>(`${base()}/menu-groups`, data)).data;
export const deleteMenuGroup = async (id: number) => api.delete(`${base()}/menu-groups/${id}`);

// ---- permissions
export interface PermissionFilters {
    portal?: string;
    module_id?: number;
    menu_group_id?: number;
    kind?: string;
    q?: string;
    active?: boolean;
}
export const getPermissions = async (filters: PermissionFilters = {}): Promise<Permission[]> =>
    (await api.get<Permission[]>(`${base()}/permissions`, { params: clean({ ...filters }) })).data;
export const savePermission = async (data: PermissionInput, id?: number): Promise<Permission> =>
    id
        ? (await api.put<Permission>(`${base()}/permissions/${id}`, data)).data
        : (await api.post<Permission>(`${base()}/permissions`, data)).data;
export const deletePermission = async (id: number, force = false) =>
    api.delete(`${base()}/permissions/${id}`, { params: { force } });

// ---- roles
export const getRoles = async (portal?: string): Promise<Role[]> =>
    (await api.get<Role[]>(`${base()}/roles`, { params: clean({ portal }) })).data;
export const getRole = async (id: number): Promise<RoleWithPermissions> =>
    (await api.get<RoleWithPermissions>(`${base()}/roles/${id}`)).data;
export const saveRole = async (data: RoleInput, id?: number): Promise<Role> =>
    id
        ? (await api.put<Role>(`${base()}/roles/${id}`, data)).data
        : (await api.post<Role>(`${base()}/roles`, data)).data;
export const deleteRole = async (id: number) => api.delete(`${base()}/roles/${id}`);
export const setRolePermissions = async (
    id: number,
    permissions: RolePermission[],
    academicStageId?: number | null,
): Promise<RoleWithPermissions> =>
    (
        await api.put<RoleWithPermissions>(`${base()}/roles/${id}/permissions`, {
            academic_stage_id: academicStageId ?? null,
            permissions,
        })
    ).data;

// ---- users
export const getAccessUsers = async (search?: string, roleId?: number): Promise<AccessUser[]> =>
    (await api.get<AccessUser[]>(`${base()}/users`, { params: clean({ search, role_id: roleId }) })).data;
export const setUserRoles = async (personId: number, roleIds: number[]) =>
    (await api.put(`${base()}/users/${personId}/roles`, { role_ids: roleIds })).data;

export const searchPeople = async (search: string, type?: string): Promise<PersonHit[]> =>
    (await api.get<PersonHit[]>(`${base()}/people`, { params: clean({ search, type }) })).data;

// ---- exceptions
export const getOverrides = async (personId?: number): Promise<PersonOverride[]> =>
    (await api.get<PersonOverride[]>(`${base()}/overrides`, { params: clean({ person_id: personId }) })).data;
export const createOverride = async (data: {
    person_id: number;
    permission_id: number;
    effect: "DENY" | "ALLOW";
    reason?: string;
}) => (await api.post(`${base()}/overrides`, data)).data;
export const deleteOverride = async (id: number) => api.delete(`${base()}/overrides/${id}`);

// ---- settings
export const getPortalSettings = async (): Promise<PortalSetting[]> =>
    (await api.get<PortalSetting[]>(`${base()}/settings`)).data;
export const savePortalSetting = async (setting: PortalSetting): Promise<PortalSetting> =>
    (
        await api.put<PortalSetting>(`${base()}/settings/${setting.portal}`, {
            menu_mode: setting.menu_mode,
            enforce_api: setting.enforce_api,
            flags: setting.flags,
        })
    ).data;
export const applyTemplate = async (): Promise<Record<string, number>> =>
    (await api.post<Record<string, number>>(`${base()}/apply-template`)).data;

// ---- the school's login (PROVISIONAL flag: core access.auth_setting)
export type LoginMode = "LEGACY" | "CORE";
export const getSchoolLoginMode = async (): Promise<LoginMode> =>
    (await api.get<{ login_mode: LoginMode }>(`/${getOrgConfig().schoolId}/auth/login-mode`)).data.login_mode;
export const saveSchoolLoginMode = async (loginMode: LoginMode): Promise<LoginMode> =>
    (await api.put<{ login_mode: LoginMode }>(`/${getOrgConfig().schoolId}/auth/login-mode`, { login_mode: loginMode }))
        .data.login_mode;
