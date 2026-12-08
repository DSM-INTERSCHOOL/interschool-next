"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { ReportFormatRead } from "@/interfaces/IAcademicReport";
import { getApiErrorMessage } from "@/lib/apiError";
import { deleteReportFormat, listReportFormats } from "@/services/academicReport.service";

import { ErrorAlert } from "../../components/FormFields";
import { useAcademicOptions } from "../../hooks/useAcademicOptions";
import {
    MODULE,
    OUTPUTS,
    REPORT_TYPES,
    formatCreatePath,
    formatEditPath,
    formatWhen,
    reportTypeLabel,
} from "./lib/formatForm";

// The report formats of the academic module: the school's own and the
// global ones (of every school). A school's own format with a global one's
// code replaces it in the school ("personalizado").
export default function ReportFormatsListPage() {
    const { stageLabel, programLabel } = useAcademicOptions();
    const [formats, setFormats] = useState<ReportFormatRead[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [reportType, setReportType] = useState("");
    const [toDelete, setToDelete] = useState<ReportFormatRead | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setFormats(await listReportFormats(MODULE));
        } catch (err) {
            setError(getApiErrorMessage(err, "Error al cargar los formatos"));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const rows = useMemo(
        () => formats.filter((format) => !reportType || format.report_type === reportType),
        [formats, reportType],
    );

    const scopeText = (scope: Record<string, string[]>) => {
        const parts = [
            ...(scope.academic_stage_id ?? []).map((stage) => stageLabel(stage)),
            ...(scope.academic_program_id ?? []).map((program) => programLabel(program)),
        ];
        const others = Object.entries(scope)
            .filter(([key, values]) => !["academic_stage_id", "academic_program_id"].includes(key) && values.length)
            .map(([key, values]) => `${key}: ${values.join(", ")}`);
        const all = [...parts, ...others];
        return all.length ? all.join(" · ") : "Todos los niveles";
    };

    const handleDelete = async () => {
        if (!toDelete) return;
        try {
            setDeleteLoading(true);
            setDeleteError(null);
            await deleteReportFormat(toDelete.code);
            await load();
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "Error al eliminar el formato"));
        } finally {
            setDeleteLoading(false);
            setToDelete(null);
        }
    };

    return (
        <>
            <PageTitle title="Formatos de impresión" />
            <div className="mt-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                            <select
                                className="select select-sm w-full sm:w-64"
                                value={reportType}
                                onChange={(e) => setReportType(e.target.value)}
                                aria-label="Filtrar por tipo de reporte">
                                <option value="">Todos los reportes</option>
                                {REPORT_TYPES.map((type) => (
                                    <option key={type.value} value={type.value}>
                                        {type.label}
                                    </option>
                                ))}
                            </select>
                            <Link href={formatCreatePath()} className="btn btn-primary">
                                <span className="iconify lucide--plus size-5"></span>
                                Nuevo formato
                            </Link>
                        </div>

                        <ErrorAlert message={deleteError} />

                        {loading && formats.length === 0 ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando formatos..." />
                            </div>
                        ) : error ? (
                            <ErrorAlert message={error} />
                        ) : (
                            <>
                                <div className="overflow-x-auto">
                                    <table className="table-zebra table w-full">
                                        <thead>
                                            <tr>
                                                <th>Formato</th>
                                                <th>Reporte</th>
                                                <th>Dónde aplica</th>
                                                <th>Origen</th>
                                                <th>Estado</th>
                                                <th>Salidas</th>
                                                <th>Modificado</th>
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {rows.length === 0 ? (
                                                <tr>
                                                    <td colSpan={8} className="text-base-content/60 py-12 text-center">
                                                        No hay formatos registrados
                                                    </td>
                                                </tr>
                                            ) : (
                                                rows.map((format) => {
                                                    const customized = !!format.replaces_global;
                                                    return (
                                                        <tr key={`${format.is_global ? "*" : "own"}-${format.code}`}>
                                                            <td className="min-w-48">
                                                                <div className="flex items-center gap-2 font-medium">
                                                                    {format.name}
                                                                    {format.is_default && (
                                                                        <span
                                                                            className="badge badge-sm badge-soft badge-primary"
                                                                            title="El que se propone primero en su reporte y alcance">
                                                                            Predeterminado
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="text-base-content/60 font-mono text-xs">
                                                                    {format.code}
                                                                </div>
                                                            </td>
                                                            <td className="text-sm">
                                                                {reportTypeLabel(format.report_type)}
                                                            </td>
                                                            <td className="min-w-32 text-sm">
                                                                {scopeText(format.scope ?? {})}
                                                            </td>
                                                            <td>
                                                                {format.is_global ? (
                                                                    <span
                                                                        className="iconify lucide--globe text-info size-5"
                                                                        title="General (de todas las escuelas): para cambiarlo aquí, personalízalo"
                                                                        aria-label="General, de todas las escuelas"
                                                                        role="img"></span>
                                                                ) : customized ? (
                                                                    <span
                                                                        className="badge badge-sm badge-soft badge-warning whitespace-nowrap"
                                                                        title="Reemplaza en esta escuela al formato de todas las escuelas con la misma clave">
                                                                        Personalizado
                                                                    </span>
                                                                ) : (
                                                                    <span className="badge badge-sm badge-soft whitespace-nowrap">
                                                                        De la escuela
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td>
                                                                <span
                                                                    className={`badge badge-sm badge-soft whitespace-nowrap ${
                                                                        format.status === "ACTIVO"
                                                                            ? "badge-success"
                                                                            : "badge-ghost"
                                                                    }`}>
                                                                    {format.status === "ACTIVO" ? "Activo" : "Inactivo"}
                                                                </span>
                                                            </td>
                                                            <td className="text-sm whitespace-nowrap">
                                                                {OUTPUTS.filter((output) =>
                                                                    format.output_formats.includes(output.value),
                                                                )
                                                                    .map((output) => output.label)
                                                                    .join(", ")}
                                                            </td>
                                                            <td className="text-base-content/70 text-xs whitespace-nowrap">
                                                                {formatWhen(format.modified)}
                                                                {format.modified_by && (
                                                                    <div>por {format.modified_by}</div>
                                                                )}
                                                            </td>
                                                            <td>
                                                                <div className="flex justify-end gap-1">
                                                                    {format.is_global ? (
                                                                        <>
                                                                            <Link
                                                                                href={formatEditPath(format.code)}
                                                                                className="btn btn-ghost btn-xs"
                                                                                title="Ver">
                                                                                <span className="iconify lucide--eye size-4"></span>
                                                                            </Link>
                                                                            <Link
                                                                                href={formatCreatePath({
                                                                                    from: format.code,
                                                                                    customize: true,
                                                                                })}
                                                                                className="btn btn-ghost btn-xs"
                                                                                title="Personalizar para esta escuela">
                                                                                <span className="iconify lucide--pencil-ruler size-4"></span>
                                                                            </Link>
                                                                        </>
                                                                    ) : (
                                                                        <Link
                                                                            href={formatEditPath(format.code)}
                                                                            className="btn btn-ghost btn-xs"
                                                                            title="Editar">
                                                                            <span className="iconify lucide--pencil size-4"></span>
                                                                        </Link>
                                                                    )}
                                                                    <Link
                                                                        href={formatCreatePath({ from: format.code })}
                                                                        className="btn btn-ghost btn-xs"
                                                                        title="Nuevo formato a partir de este">
                                                                        <span className="iconify lucide--copy-plus size-4"></span>
                                                                    </Link>
                                                                    {!format.is_global && (
                                                                        <button
                                                                            className="btn btn-ghost btn-xs text-error"
                                                                            title="Eliminar"
                                                                            onClick={() => setToDelete(format)}>
                                                                            <span className="iconify lucide--trash-2 size-4"></span>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="text-base-content/60 mt-2 text-sm">
                                    {rows.length} {rows.length === 1 ? "formato" : "formatos"}. Los generales (
                                    <span className="iconify lucide--globe text-info inline-block size-3.5 align-middle"></span>
                                    , de todas las escuelas) no se cambian aquí: personalízalos (
                                    <span className="iconify lucide--pencil-ruler inline-block size-3.5 align-middle"></span>
                                    ) para tener la versión de esta escuela, que los reemplaza.
                                </p>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <DeleteConfirmationModal
                isOpen={toDelete !== null}
                onClose={() => setToDelete(null)}
                onConfirm={handleDelete}
                title="Eliminar formato"
                message={
                    toDelete?.replaces_global
                        ? "¿Eliminar la versión de esta escuela? Se volverá a usar el formato de todas las escuelas con la misma clave."
                        : "¿Estás seguro de que deseas eliminar este formato? Ya no se ofrecerá al imprimir."
                }
                itemName={toDelete ? `${toDelete.code} — ${toDelete.name}` : undefined}
                loading={deleteLoading}
            />
        </>
    );
}
