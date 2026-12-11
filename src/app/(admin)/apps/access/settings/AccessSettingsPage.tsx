"use client";

import { useEffect, useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { PortalSetting, portalLabel } from "@/interfaces/IAccess";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    LoginMode,
    applyTemplate,
    getPortalSettings,
    getSchoolLoginMode,
    savePortalSetting,
    saveSchoolLoginMode,
} from "@/services/access.service";

import { ErrorAlert } from "../../academic/components/FormFields";

// The flags a permission may require (requires_setting), by portal.
const KNOWN_FLAGS: Record<string, { key: string; label: string }[]> = {
    TEACHER: [
        { key: "aspects_catalog", label: "Catálogo de aspectos de evaluación continua" },
        { key: "integrated_grades", label: "Calificaciones integradas" },
    ],
    STUDENT: [],
    META: [],
};

export default function AccessSettingsPage() {
    const [settings, setSettings] = useState<PortalSetting[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [savedPortal, setSavedPortal] = useState<string | null>(null);
    const [templateResult, setTemplateResult] = useState<Record<string, number> | null>(null);
    const [loginMode, setLoginMode] = useState<LoginMode>("LEGACY");
    const [savedLoginMode, setSavedLoginMode] = useState<LoginMode>("LEGACY");

    useEffect(() => {
        getPortalSettings()
            .then(setSettings)
            .catch((err) => setError(getApiErrorMessage(err, "No se pudo cargar la configuración")))
            .finally(() => setLoading(false));
        getSchoolLoginMode()
            .then((mode) => {
                setLoginMode(mode);
                setSavedLoginMode(mode);
            })
            .catch((err) => setError(getApiErrorMessage(err, "No se pudo leer el modo de inicio de sesión")));
    }, []);

    const saveLoginMode = async () => {
        setError(null);
        try {
            const mode = await saveSchoolLoginMode(loginMode);
            setLoginMode(mode);
            setSavedLoginMode(mode);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo cambiar el modo de inicio de sesión"));
        }
    };

    const patch = (portal: string, change: Partial<PortalSetting>) =>
        setSettings((current) => current.map((s) => (s.portal === portal ? { ...s, ...change } : s)));

    const save = async (setting: PortalSetting) => {
        setError(null);
        try {
            await savePortalSetting(setting);
            setSavedPortal(setting.portal);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo guardar"));
        }
    };

    const runTemplate = async () => {
        setError(null);
        try {
            setTemplateResult(await applyTemplate());
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo aplicar la plantilla"));
        }
    };

    if (loading) return <LoadingSpinner message="Cargando..." />;

    return (
        <>
            <PageTitle title="Configuración de accesos" />
            <ErrorAlert message={error} />
            <div className="mt-6 grid gap-4 lg:grid-cols-3">
                {settings.map((setting) => (
                    <div key={setting.portal} className="card bg-base-100 shadow-lg">
                        <div className="card-body gap-3">
                            <h3 className="card-title text-base">{portalLabel(setting.portal)}</h3>
                            {setting.portal === "STUDENT" && (
                                <label className="form-control">
                                    <span className="label-text mb-1">Menú</span>
                                    <select
                                        className="select select-bordered select-sm"
                                        value={setting.menu_mode}
                                        onChange={(e) =>
                                            patch(setting.portal, {
                                                menu_mode: e.target.value as PortalSetting["menu_mode"],
                                            })
                                        }>
                                        <option value="GENERAL">General (igual para todos los niveles)</option>
                                        <option value="BY_STAGE">Por nivel</option>
                                    </select>
                                </label>
                            )}
                            <label className="label cursor-pointer items-start justify-start gap-3 whitespace-normal">
                                <input
                                    type="checkbox"
                                    className="toggle toggle-primary toggle-sm mt-0.5"
                                    checked={setting.enforce_api}
                                    onChange={(e) => patch(setting.portal, { enforce_api: e.target.checked })}
                                />
                                <span>
                                    Las APIs revisan los permisos
                                    <span className="text-base-content/60 block text-xs">
                                        Apagado: el menú se arma con los permisos, pero las APIs no los exigen (como
                                        hoy).
                                    </span>
                                </span>
                            </label>
                            {KNOWN_FLAGS[setting.portal]?.map((flag) => (
                                <label
                                    key={flag.key}
                                    className="label cursor-pointer justify-start gap-3 whitespace-normal">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-sm"
                                        checked={!!setting.flags?.[flag.key]}
                                        onChange={(e) =>
                                            patch(setting.portal, {
                                                flags: { ...setting.flags, [flag.key]: e.target.checked },
                                            })
                                        }
                                    />
                                    {flag.label}
                                </label>
                            ))}
                            <div className="card-actions items-center justify-end">
                                {savedPortal === setting.portal && (
                                    <span className="text-success text-sm">Guardado</span>
                                )}
                                <button className="btn btn-primary btn-sm" onClick={() => save(setting)}>
                                    Guardar
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            <div className="card bg-base-100 mt-4 shadow-lg">
                <div className="card-body gap-3">
                    <h3 className="card-title text-base">
                        Inicio de sesión <span className="badge badge-warning badge-sm">Provisional</span>
                    </h3>
                    <label className="label cursor-pointer items-start justify-start gap-3 whitespace-normal">
                        <input
                            type="checkbox"
                            className="toggle toggle-primary toggle-sm mt-0.5"
                            checked={loginMode === "CORE"}
                            onChange={(e) => setLoginMode(e.target.checked ? "CORE" : "LEGACY")}
                        />
                        <span>
                            Usar el modelo nuevo de accesos
                            <span className="text-base-content/60 block text-xs">
                                Encendido: la escuela entra con su usuario y contraseña de core, y el menú sale del tipo
                                de usuario y sus roles de estas pantallas. Apagado: el inicio de sesión del sistema
                                anterior, como hoy.
                            </span>
                        </span>
                    </label>
                    {loginMode === "CORE" && savedLoginMode !== "CORE" && (
                        <div role="alert" className="alert alert-warning alert-soft text-sm">
                            Con el modelo nuevo no se inicia sesión en el sistema anterior: las opciones del menú que
                            abren sus pantallas (Sistema anterior) pedirán entrar de nuevo. Aplica desde el siguiente
                            inicio de sesión; las sesiones abiertas siguen igual.
                        </div>
                    )}
                    <div className="card-actions items-center justify-end">
                        <span className="text-base-content/60 text-sm">
                            Actual: {savedLoginMode === "CORE" ? "modelo nuevo" : "sistema anterior"}
                        </span>
                        <button
                            className="btn btn-primary btn-sm"
                            disabled={loginMode === savedLoginMode}
                            onClick={saveLoginMode}>
                            Guardar
                        </button>
                    </div>
                </div>
            </div>
            <div className="card bg-base-100 mt-4 shadow-lg">
                <div className="card-body">
                    <h3 className="card-title text-base">Plantilla</h3>
                    <p className="text-base-content/70 text-sm">
                        Copia a la escuela los módulos, grupos, permisos y roles de la plantilla que todavía no tiene.
                        Lo que la escuela ya tiene no cambia.
                    </p>
                    <div className="card-actions items-center justify-end">
                        {templateResult && (
                            <span className="text-sm">
                                Agregados: {templateResult.modules} módulos, {templateResult.menu_groups} grupos,{" "}
                                {templateResult.permissions} permisos, {templateResult.roles} roles,{" "}
                                {templateResult.role_permissions} asignaciones
                            </span>
                        )}
                        <button className="btn btn-sm" onClick={runTemplate}>
                            Aplicar plantilla
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}
