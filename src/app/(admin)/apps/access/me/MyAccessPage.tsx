"use client";

import { useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { EffectiveAccess, MenuItem } from "@/interfaces/IAccess";
import { getApiErrorMessage } from "@/lib/apiError";
import { getMyAccess, getMyToolbar, setMyToolbar } from "@/services/access.service";
import { useAuthStore } from "@/store/useAuthStore";

import { ErrorAlert } from "../../academic/components/FormFields";

// (the login's permisos, kept while the new menu is being tried)
const KEPT = "access.loginPermisos";

const hrefOf = (item: MenuItem) =>
    item.target_type === "ROUTE" ? (item.route ?? "#") : item.target_type === "URL" ? (item.action ?? "#") : "/legacy";

// What the access catalogs give the logged-in person. The login stays as
// it is: "Probar en el menú" puts this list in the sidebar for this
// session, "Volver al del login" puts the login's back.
export default function MyAccessPage() {
    const setPermisos = useAuthStore((state) => state.setPermisos);
    const permisos = useAuthStore((state) => state.permisos);
    const [data, setData] = useState<EffectiveAccess | null>(null);
    const [toolbar, setToolbar] = useState<MenuItem[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [trying, setTrying] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        setTrying(sessionStorage.getItem(KEPT) !== null);
        getMyAccess()
            .then(setData)
            .catch((err) => setError(getApiErrorMessage(err, "No se pudo calcular tu acceso")));
        getMyToolbar()
            .then(setToolbar)
            .catch(() => setToolbar([]));
    }, []);

    const tryIt = () => {
        if (!data) return;
        if (sessionStorage.getItem(KEPT) === null) sessionStorage.setItem(KEPT, JSON.stringify(permisos));
        setPermisos(data.permisos as never);
        setTrying(true);
    };
    const restore = () => {
        const kept = sessionStorage.getItem(KEPT);
        if (kept !== null) setPermisos(JSON.parse(kept));
        sessionStorage.removeItem(KEPT);
        setTrying(false);
    };

    const chosen = useMemo(() => new Set(toolbar.map((t) => t.id)), [toolbar]);
    const flip = (item: MenuItem) => {
        setSaved(false);
        setToolbar((current) => (chosen.has(item.id) ? current.filter((t) => t.id !== item.id) : [...current, item]));
    };
    const move = (index: number, delta: number) => {
        setSaved(false);
        setToolbar((current) => {
            const next = [...current];
            const [item] = next.splice(index, 1);
            next.splice(Math.max(0, Math.min(next.length, index + delta)), 0, item);
            return next;
        });
    };
    const saveToolbar = async () => {
        try {
            setToolbar(await setMyToolbar(toolbar.map((t, i) => ({ permission_id: t.id, position: i }))));
            setSaved(true);
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudieron guardar los accesos directos"));
        }
    };

    if (!data && !error) return <LoadingSpinner message="Calculando tu acceso..." />;

    const groups = new Map<string, MenuItem[]>();
    data?.menu.forEach((item) => {
        const key = `${item.module ?? ""} › ${item.group ?? ""}`;
        groups.set(key, [...(groups.get(key) ?? []), item]);
    });

    return (
        <>
            <PageTitle title="Mi menú (nuevo modelo de accesos)" />
            <ErrorAlert message={error} />
            {data && (
                <div className="mt-6 grid gap-4 lg:grid-cols-2">
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="badge badge-soft badge-info">Portal {data.portal}</span>
                                <span className="badge badge-soft">{data.menu.length} opciones</span>
                                {data.academic_stage_id && (
                                    <span className="badge badge-soft">nivel {data.academic_stage_id}</span>
                                )}
                                <span className={`badge badge-soft ${data.enforce_api ? "badge-warning" : ""}`}>
                                    APIs {data.enforce_api ? "revisan" : "no revisan"} permisos
                                </span>
                            </div>
                            <div className="alert alert-soft text-sm">
                                {trying
                                    ? "La barra lateral muestra este menú (solo en esta sesión)."
                                    : "La barra lateral muestra el menú que dio el inicio de sesión."}
                                {trying ? (
                                    <button className="btn btn-sm" onClick={restore}>
                                        Volver al del login
                                    </button>
                                ) : (
                                    <button
                                        className="btn btn-sm btn-primary"
                                        onClick={tryIt}
                                        disabled={!data.menu.length}>
                                        Probar en el menú
                                    </button>
                                )}
                            </div>
                            {groups.size === 0 && (
                                <div className="text-base-content/60">
                                    No tienes opciones: asígnate un rol en Usuarios y roles.
                                </div>
                            )}
                            {Array.from(groups.entries()).map(([group, items]) => (
                                <div key={group}>
                                    <div className="text-sm font-semibold">{group}</div>
                                    <ul className="mt-1">
                                        {items.map((item) => (
                                            <li key={item.id} className="flex items-center gap-2 py-0.5 text-sm">
                                                <input
                                                    type="checkbox"
                                                    className="checkbox checkbox-xs"
                                                    title="Acceso directo"
                                                    checked={chosen.has(item.id)}
                                                    onChange={() => flip(item)}
                                                />
                                                {item.target_type === "ROUTE" ? (
                                                    <Link href={hrefOf(item)} className="link-hover">
                                                        {item.label}
                                                    </Link>
                                                ) : (
                                                    <span>{item.label}</span>
                                                )}
                                                {item.target_type === "LEGACY" && (
                                                    <span className="badge badge-xs badge-ghost">anterior</span>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="card bg-base-100 h-fit shadow-lg">
                        <div className="card-body gap-3">
                            <h3 className="card-title text-base">Accesos directos</h3>
                            <p className="text-base-content/60 text-sm">
                                Marca opciones de tu menú a la izquierda y ordénalas.
                            </p>
                            {toolbar.length === 0 && (
                                <div className="text-base-content/60 text-sm">Sin accesos directos.</div>
                            )}
                            <ul className="flex flex-col gap-1">
                                {toolbar.map((item, index) => (
                                    <li
                                        key={item.id}
                                        className="bg-base-200 rounded-box flex items-center gap-2 px-3 py-1 text-sm">
                                        <span className="grow">{item.label}</span>
                                        <button
                                            className="btn btn-ghost btn-xs"
                                            onClick={() => move(index, -1)}
                                            disabled={index === 0}>
                                            ↑
                                        </button>
                                        <button
                                            className="btn btn-ghost btn-xs"
                                            onClick={() => move(index, 1)}
                                            disabled={index === toolbar.length - 1}>
                                            ↓
                                        </button>
                                        <button className="btn btn-ghost btn-xs" onClick={() => flip(item)}>
                                            ✕
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <div className="card-actions items-center justify-end">
                                {saved && <span className="text-success text-sm">Guardado</span>}
                                <button className="btn btn-primary btn-sm" onClick={saveToolbar}>
                                    Guardar accesos directos
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
