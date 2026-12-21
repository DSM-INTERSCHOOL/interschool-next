"use client";

import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { GradeConfigRead } from "@/interfaces/IGradeConfig";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { deleteGradeConfig } from "@/services/gradeConfig.service";

import { ErrorAlert } from "../../components/FormFields";
import {
    COURSE_TYPE_OPTIONS,
    TERM_RULE_TYPE_OPTIONS,
    formatDate,
    gradeConfigCreatePath,
    gradeConfigEditPath,
    labelOf,
} from "../constants";
import { ConfigStatus, configStatuses, describeSettings, fromApi } from "../lib/configForm";

const STATUS_BADGES: Record<ConfigStatus, { label: string; className: string }> = {
    CURRENT: { label: "Vigente", className: "badge-success" },
    SCHEDULED: { label: "Programada", className: "badge-info" },
    REPLACED: { label: "Anterior", className: "badge-ghost" },
};

export type InheritedFrom = "CURRICULUM" | "GENERAL" | null;

// The configs of a curriculum or course: its own versions and the one it
// takes today without them, and where that one comes from.
export interface ScopedConfigs {
    own: GradeConfigRead[];
    inherited: GradeConfigRead | null;
    inheritedFrom: InheritedFrom;
}

const INHERITED_LABELS: Record<Exclude<InheritedFrom, null>, string> = {
    CURRICULUM: "Heredada del plan de estudios",
    GENERAL: "Heredada de la general",
};

// "Registro · Periodo: promedio final" ("" without rules).
const rulesText = (config: GradeConfigRead) =>
    [
        ...(config.type_rules ?? []).map((rule) =>
            rule.course_types.map((type) => labelOf(COURSE_TYPE_OPTIONS, type)).join(", "),
        ),
        ...(config.term_rules ?? []).map(
            (rule) =>
                `Periodo: ${rule.term_types
                    .map((type) => labelOf(TERM_RULE_TYPE_OPTIONS, type))
                    .join(", ")
                    .toLowerCase()}`,
        ),
    ].join(" · ");

const Summary = ({ config }: { config: GradeConfigRead }) => {
    const rules = rulesText(config);
    return (
        <div className="text-sm">
            <div>{describeSettings(fromApi(config).general)}</div>
            {rules && <div className="text-base-content/60">Reglas: {rules}</div>}
        </div>
    );
};

interface ScopedGradeConfigProps {
    scope: { curriculum: string } | { course: string };
    noun: string; // "plan", "curso"
    load: () => Promise<ScopedConfigs>;
    description: string;
    inheritedLink?: (from: InheritedFrom) => ReactNode; // where the inherited one is set
}

// The grade config a curriculum's or a course's grades take. Until it has
// one of its own it is only a view of the one it inherits (the curriculum's
// or the general one); customizing it copies that one into its own config,
// which is made only when saved.
export function ScopedGradeConfig({
    scope,
    noun,
    load: fetchConfigs,
    description,
    inheritedLink,
}: ScopedGradeConfigProps) {
    const [data, setData] = useState<ScopedConfigs | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [toDelete, setToDelete] = useState<GradeConfigRead | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const load = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            setData(await fetchConfigs());
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cargar la configuración de calificaciones"));
        } finally {
            setLoading(false);
        }
    }, [fetchConfigs]);

    useEffect(() => {
        load();
    }, [load]);

    const own = useMemo(() => data?.own ?? [], [data]);
    const statuses = useMemo(() => configStatuses(own), [own]);
    const current = own.find((config) => statuses.get(config.grade_config_id) === "CURRENT") ?? null;
    const inherited = data?.inherited ?? null;
    const inheritedFrom = data?.inheritedFrom ?? null;
    const applied = current ?? inherited;
    const firstOwn = own[0];
    const createPath = (from?: string) => gradeConfigCreatePath({ ...scope, from });

    const handleDelete = async () => {
        if (!toDelete) return;
        try {
            setDeleteLoading(true);
            await deleteGradeConfig({ schoolId: getOrgConfig().schoolId, gradeConfigId: toDelete.grade_config_id });
            await load();
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al eliminar la configuración"));
        } finally {
            setDeleteLoading(false);
            setToDelete(null);
        }
    };

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h3 className="card-title text-base">
                            <span className="iconify lucide--sliders-horizontal size-5"></span>
                            Configuración de calificaciones
                        </h3>
                        <p className="text-base-content/60 text-sm">{description}</p>
                    </div>
                    {!loading && !error && (
                        <div className="flex gap-2">
                            {own.length > 0 ? (
                                <Link
                                    href={createPath((current ?? own[own.length - 1]).grade_config_id)}
                                    className="btn btn-outline btn-sm">
                                    <span className="iconify lucide--copy-plus size-4"></span>
                                    Nueva versión
                                </Link>
                            ) : (
                                <Link href={createPath(inherited?.grade_config_id)} className="btn btn-primary btn-sm">
                                    <span className="iconify lucide--pencil size-4"></span>
                                    {inherited ? `Personalizar para este ${noun}` : `Crear configuración del ${noun}`}
                                </Link>
                            )}
                        </div>
                    )}
                </div>

                {loading ? (
                    <div className="flex justify-center py-6">
                        <span className="loading loading-spinner loading-md"></span>
                    </div>
                ) : error ? (
                    <ErrorAlert message={error} />
                ) : (
                    <div className="mt-2 space-y-4">
                        <div className="bg-base-200/60 rounded-box space-y-1 px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="text-base-content/60">Aplica hoy:</span>
                                {applied ? (
                                    <>
                                        <span
                                            className={`badge badge-sm badge-soft ${current ? "badge-primary" : "badge-ghost"}`}>
                                            {current
                                                ? `Propia del ${noun}`
                                                : inheritedFrom
                                                  ? INHERITED_LABELS[inheritedFrom]
                                                  : "Heredada"}
                                        </span>
                                        <span className="font-mono text-xs">{applied.grade_config_id}</span>
                                        <span className="text-base-content/60">
                                            desde {formatDate(applied.effective_date)}
                                        </span>
                                        {!current && inheritedLink?.(inheritedFrom)}
                                    </>
                                ) : (
                                    <span className="badge badge-sm badge-soft badge-warning">Sin configuración</span>
                                )}
                            </div>
                            {applied ? (
                                <Summary config={applied} />
                            ) : (
                                <p className="text-sm">
                                    No hay configuración que aplique: las calificaciones se capturan con números, con la
                                    escala del plan de estudios.
                                </p>
                            )}
                            {own.length === 0 && inherited && (
                                <p className="text-base-content/60 text-sm">
                                    Aquí solo se consulta. Al personalizarla se copian sus ajustes al {noun} y su
                                    configuración propia se crea al guardar.
                                </p>
                            )}
                            {own.length > 0 && inherited && firstOwn && (
                                <p className="text-base-content/60 text-sm">
                                    En los periodos que abrieron antes del {formatDate(firstOwn.effective_date)}, el{" "}
                                    {noun} usa la configuración heredada ({inherited.grade_config_id}).
                                </p>
                            )}
                        </div>

                        {own.length > 0 && (
                            <div className="overflow-x-auto">
                                <table className="table-sm table w-full">
                                    <thead>
                                        <tr>
                                            <th>Desde</th>
                                            <th>Estado</th>
                                            <th>Ajustes</th>
                                            <th>Clave</th>
                                            <th className="text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {[...own].reverse().map((config) => {
                                            const status =
                                                STATUS_BADGES[statuses.get(config.grade_config_id) ?? "CURRENT"];
                                            return (
                                                <tr key={config.grade_config_id}>
                                                    <td className="whitespace-nowrap">
                                                        {formatDate(config.effective_date)}
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={`badge badge-sm badge-soft whitespace-nowrap ${status.className}`}>
                                                            {status.label}
                                                        </span>
                                                    </td>
                                                    <td className="min-w-56">
                                                        <Summary config={config} />
                                                    </td>
                                                    <td className="font-mono text-xs">{config.grade_config_id}</td>
                                                    <td>
                                                        <div className="flex justify-end gap-1">
                                                            <Link
                                                                href={gradeConfigEditPath(config.grade_config_id)}
                                                                className="btn btn-ghost btn-xs"
                                                                title="Editar">
                                                                <span className="iconify lucide--pencil size-4"></span>
                                                            </Link>
                                                            <button
                                                                className="btn btn-ghost btn-xs text-error"
                                                                title="Eliminar"
                                                                onClick={() => setToDelete(config)}>
                                                                <span className="iconify lucide--trash-2 size-4"></span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <DeleteConfirmationModal
                isOpen={toDelete !== null}
                onClose={() => setToDelete(null)}
                onConfirm={handleDelete}
                title={`Eliminar configuración del ${noun}`}
                message={
                    own.length === 1
                        ? `¿Eliminar la configuración del ${noun}? Volverá a usar la configuración heredada.`
                        : `¿Eliminar esta versión? Los periodos que la usaban tomarán la versión anterior del ${noun} o, si no hay, la configuración heredada.`
                }
                itemName={
                    toDelete ? `${toDelete.grade_config_id} — desde ${formatDate(toDelete.effective_date)}` : undefined
                }
                loading={deleteLoading}
            />
        </div>
    );
}
