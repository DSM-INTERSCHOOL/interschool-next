"use client";

import { useEffect, useState } from "react";

import { EffectiveAccess } from "@/interfaces/IAccess";
import { getApiErrorMessage } from "@/lib/apiError";
import { getPersonAccess } from "@/services/access.service";

// What someone ends up with: their menu (by module and group) and the keys
// the APIs check.
export function EffectiveModal({
    internalId,
    name,
    onClose,
}: {
    internalId: string | null;
    name?: string;
    onClose: () => void;
}) {
    const [data, setData] = useState<EffectiveAccess | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!internalId) return;
        setData(null);
        setError(null);
        getPersonAccess(internalId)
            .then(setData)
            .catch((err) => setError(getApiErrorMessage(err, "No se pudo calcular")));
    }, [internalId]);

    if (!internalId) return null;
    const groups = new Map<string, string[]>();
    data?.menu.forEach((item) => {
        const key = `${item.module ?? ""} › ${item.group ?? ""}`;
        groups.set(key, [...(groups.get(key) ?? []), item.label]);
    });

    return (
        <div className="modal modal-open">
            <div className="modal-box max-w-2xl">
                <h3 className="text-lg font-bold">Lo que ve {name ?? internalId}</h3>
                {error && <div className="alert alert-error my-3">{error}</div>}
                {!data && !error && <span className="loading loading-spinner my-6"></span>}
                {data && (
                    <div className="mt-3 flex flex-col gap-3">
                        <div className="text-base-content/70 text-sm">
                            Portal {data.portal} · {data.menu.length} opciones de menú
                            {data.academic_stage_id ? ` · menú del nivel ${data.academic_stage_id}` : ""}
                            {data.enforce_api ? " · las APIs revisan estos permisos" : " · las APIs aún no los revisan"}
                        </div>
                        {groups.size === 0 && <div className="text-base-content/60">Sin opciones de menú.</div>}
                        {Array.from(groups.entries()).map(([group, labels]) => (
                            <div key={group}>
                                <div className="text-sm font-semibold">{group}</div>
                                <div className="text-base-content/80 text-sm">{labels.join(" · ")}</div>
                            </div>
                        ))}
                        <details>
                            <summary className="cursor-pointer text-sm">Claves ({data.keys.length})</summary>
                            <div className="mt-1 flex flex-wrap gap-1">
                                {data.keys.map((key) => (
                                    <span key={key} className="badge badge-sm badge-ghost font-mono">
                                        {key}
                                    </span>
                                ))}
                            </div>
                        </details>
                    </div>
                )}
                <div className="modal-action">
                    <button className="btn" onClick={onClose}>
                        Cerrar
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={onClose}></div>
        </div>
    );
}
