"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { PageTitle } from "@/components/PageTitle";
import { Permission, PersonHit, PersonOverride, portalLabel } from "@/interfaces/IAccess";
import { getApiErrorMessage } from "@/lib/apiError";
import { createOverride, deleteOverride, getOverrides, getPermissions, searchPeople } from "@/services/access.service";

import { ErrorAlert } from "../../academic/components/FormFields";
import { EffectiveModal } from "../components/EffectiveModal";
import { matches } from "../lib";

const portalOf = (type: string) =>
    ["STUDENT", "RELATIVE"].includes(type.toUpperCase())
        ? "STUDENT"
        : type.toUpperCase() === "TEACHER"
          ? "TEACHER"
          : "META";

// A person's exceptions over what their roles give (legacy
// MenuAlumnoRestriccion): quitar (DENY) or dar (ALLOW) one option.
export default function RestrictionsPage() {
    const [overrides, setOverrides] = useState<PersonOverride[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [hits, setHits] = useState<PersonHit[]>([]);
    const [person, setPerson] = useState<PersonHit | null>(null);
    const [permissions, setPermissions] = useState<Permission[]>([]);
    const [permQuery, setPermQuery] = useState("");
    const [permissionId, setPermissionId] = useState<number | null>(null);
    const [effect, setEffect] = useState<"DENY" | "ALLOW">("DENY");
    const [reason, setReason] = useState("");
    const [viewing, setViewing] = useState<PersonHit | null>(null);

    const load = useCallback(() => {
        getOverrides()
            .then(setOverrides)
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar las excepciones")));
    }, []);
    useEffect(load, [load]);

    useEffect(() => {
        if (search.trim().length < 2) {
            setHits([]);
            return;
        }
        const timer = setTimeout(
            () =>
                searchPeople(search)
                    .then(setHits)
                    .catch(() => setHits([])),
            300,
        );
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        if (!person) return;
        setPermissionId(null);
        getPermissions({ portal: portalOf(person.type), kind: "MENU" })
            .then(setPermissions)
            .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar los permisos")));
    }, [person]);

    const options = useMemo(
        () => permissions.filter((p) => matches(p, permQuery)).slice(0, 50),
        [permissions, permQuery],
    );

    const add = async () => {
        if (!person || !permissionId) return;
        try {
            await createOverride({ person_id: person.person_id, permission_id: permissionId, effect, reason });
            setPermissionId(null);
            setReason("");
            load();
        } catch (err) {
            setError(getApiErrorMessage(err, "No se pudo guardar la excepción"));
        }
    };

    return (
        <>
            <PageTitle title="Excepciones por persona" />
            <div className="mt-6 grid gap-4 lg:grid-cols-[380px_1fr]">
                <div className="card bg-base-100 h-fit shadow-lg">
                    <div className="card-body gap-3">
                        <h3 className="font-semibold">Nueva excepción</h3>
                        <label className="input input-sm">
                            <span className="iconify lucide--search text-base-content/60 size-4"></span>
                            <input
                                type="search"
                                placeholder="Buscar persona (nombre o usuario)"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </label>
                        {hits.length > 0 && !person && (
                            <ul className="menu bg-base-200 rounded-box p-1">
                                {hits.map((hit) => (
                                    <li key={hit.person_id}>
                                        <button onClick={() => setPerson(hit)}>
                                            {hit.name}{" "}
                                            <span className="text-xs opacity-60">
                                                {hit.person_internal_id} · {hit.type}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {person && (
                            <>
                                <div className="bg-base-200 rounded-box flex items-center gap-2 p-2 text-sm">
                                    <span className="grow">
                                        <b>{person.name}</b> · {person.type} · {portalLabel(portalOf(person.type))}
                                    </span>
                                    <button className="btn btn-ghost btn-xs" onClick={() => setViewing(person)}>
                                        Ver menú
                                    </button>
                                    <button className="btn btn-ghost btn-xs" onClick={() => setPerson(null)}>
                                        ✕
                                    </button>
                                </div>
                                <div className="join">
                                    <button
                                        className={`btn btn-sm join-item ${effect === "DENY" ? "btn-error" : ""}`}
                                        onClick={() => setEffect("DENY")}>
                                        Quitar
                                    </button>
                                    <button
                                        className={`btn btn-sm join-item ${effect === "ALLOW" ? "btn-success" : ""}`}
                                        onClick={() => setEffect("ALLOW")}>
                                        Dar
                                    </button>
                                </div>
                                <input
                                    className="input input-sm"
                                    placeholder="Buscar opción del menú"
                                    value={permQuery}
                                    onChange={(e) => setPermQuery(e.target.value)}
                                />
                                <ul className="border-base-300 rounded-box max-h-64 overflow-y-auto border">
                                    {options.map((p) => (
                                        <li key={p.id}>
                                            <label className="hover:bg-base-200 flex cursor-pointer gap-2 p-2 text-sm">
                                                <input
                                                    type="radio"
                                                    className="radio radio-xs mt-1"
                                                    checked={permissionId === p.id}
                                                    onChange={() => setPermissionId(p.id)}
                                                />
                                                <span>
                                                    <b>{p.label}</b>
                                                    <span className="text-base-content/60 block text-xs">
                                                        {p.module_name} › {p.group_label}
                                                        {p.description ? ` · ${p.description}` : ""}
                                                    </span>
                                                </span>
                                            </label>
                                        </li>
                                    ))}
                                </ul>
                                <input
                                    className="input input-sm"
                                    placeholder="Motivo (opcional)"
                                    value={reason}
                                    onChange={(e) => setReason(e.target.value)}
                                />
                                <button className="btn btn-primary btn-sm" disabled={!permissionId} onClick={add}>
                                    Guardar excepción
                                </button>
                            </>
                        )}
                    </div>
                </div>
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <ErrorAlert message={error} />
                        <table className="table-zebra table-sm table">
                            <thead>
                                <tr>
                                    <th>Persona</th>
                                    <th>Opción</th>
                                    <th>Excepción</th>
                                    <th>Motivo</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {overrides.length === 0 && (
                                    <tr>
                                        <td colSpan={5} className="text-base-content/60 py-10 text-center">
                                            No hay excepciones
                                        </td>
                                    </tr>
                                )}
                                {overrides.map((o) => (
                                    <tr key={o.id}>
                                        <td>
                                            <div className="font-medium">{o.person_name}</div>
                                            <div className="text-base-content/60 text-xs">
                                                {o.person_internal_id} · {o.person_type}
                                            </div>
                                        </td>
                                        <td>{o.permission_label}</td>
                                        <td>
                                            <span
                                                className={`badge badge-sm badge-soft ${o.effect === "DENY" ? "badge-error" : "badge-success"}`}>
                                                {o.effect === "DENY" ? "Quitado" : "Dado"}
                                            </span>
                                        </td>
                                        <td className="text-sm">{o.reason}</td>
                                        <td className="text-right">
                                            <button
                                                className="btn btn-ghost btn-xs text-error"
                                                onClick={() => deleteOverride(o.id).then(load)}>
                                                Quitar
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
            <EffectiveModal
                internalId={viewing?.person_internal_id ?? null}
                name={viewing?.name}
                onClose={() => setViewing(null)}
            />
        </>
    );
}
