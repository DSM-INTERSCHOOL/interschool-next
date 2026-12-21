// Login by the school's flag (PROVISIONAL, core access.auth_setting.login_mode):
//   LEGACY  the current login, untouched: getPermisos (/web-login)
//   CORE    the new model: core authenticates with person + credential and
//           builds the menu from the person's type and roles
// The CORE response has the legacy shape (meta_data.permisos, status
// 'seleccion_alumno' + alumnos for a relative), so the store reads it as it is.
// When the school has a legacy, core also opens its session and answers its
// cookies (`cookies`), as the legacy login does: they're set the same way.
import axios from "axios";

import { getDeviceId } from "@/lib/deviceId";
import { getOrgConfig } from "@/lib/orgConfig";
import { type PermisosResponse, getPermisos, removeDuplicateDomainCookies } from "@/services/auth.service";

export type LoginMode = "LEGACY" | "CORE";

interface LoginRequest {
    person_id: string;
    password: string;
}

const apiBase = () => process.env.NEXT_PUBLIC_API_BASE_URL;

const failure = (error: unknown, fallback: string): Error => {
    if (!axios.isAxiosError(error)) return new Error(fallback);
    const status = error.response?.status ?? 0;
    const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
    const message = typeof detail === "string" ? detail : undefined;
    if (status === 401) return new Error(message ?? "Error de acceso");
    if (status >= 500) return new Error(message ?? "Hubo un problema. Intenta más tarde");
    return new Error(message ?? fallback);
};

/** The legacy session's cookies core answered, as the legacy login sets them. */
const setLegacyCookies = async (cookies?: string[]): Promise<void> => {
    if (!cookies?.length) return;
    for (const cookie of cookies) document.cookie = cookie;
    await new Promise((resolve) => setTimeout(resolve, 100));
    removeDuplicateDomainCookies();
};

/** The school's login; LEGACY when it can't be asked (a core without the endpoint). */
export const getLoginMode = async (schoolId: string | number): Promise<LoginMode> => {
    try {
        const { data } = await axios.get<{ login_mode: string }>(`${apiBase()}/schools/${schoolId}/auth/login-mode`);
        return data.login_mode === "CORE" ? "CORE" : "LEGACY";
    } catch {
        return "LEGACY";
    }
};

/** Logs in with the school's model. */
export const loginBySchool = async (credentials: LoginRequest): Promise<PermisosResponse> => {
    const { schoolId, portalName } = getOrgConfig();
    if (!schoolId || (await getLoginMode(schoolId)) !== "CORE") {
        return getPermisos(credentials);
    }
    try {
        const { data } = await axios.post<PermisosResponse>(
            `${apiBase()}/schools/${schoolId}/auth/login`,
            { person_id: credentials.person_id, password: credentials.password },
            {
                headers: {
                    "x-device-id": getDeviceId(),
                    "x-url-origin": portalName ?? "",
                    "Content-Type": "application/json",
                },
            },
        );
        await setLegacyCookies(data.cookies);
        return data;
    } catch (error) {
        throw failure(error, "Error al iniciar sesión");
    }
};

/** A relative's chosen student (new model): that student's menu; with the
 *  login's legacy cookies, the legacy session takes the student too. */
export const selectStudentCore = async (
    studentId: string,
    token: string,
    cookies?: string[],
): Promise<PermisosResponse> => {
    const { schoolId } = getOrgConfig();
    try {
        const { data } = await axios.post<PermisosResponse>(
            `${apiBase()}/schools/${schoolId}/auth/select-student`,
            { student_id: studentId, ...(cookies?.length ? { cookies } : {}) },
            { headers: { Authorization: `Bearer ${token}`, "x-device-id": getDeviceId() } },
        );
        await setLegacyCookies(data.cookies);
        return data;
    } catch (error) {
        throw failure(error, "Error al obtener permisos del estudiante");
    }
};
