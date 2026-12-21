"use client";

import { useEffect, useMemo, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { FormulaRead } from "@/interfaces/IFormula";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { deleteFormula, getFormulas } from "@/services/formula.service";

import { ErrorAlert } from "../components/FormFields";
import { fieldLabel, formatTimestamp, formulaCreatePath, formulaEditPath, sortFields } from "./constants";

// The catalog of formulas: result terms in formula mode take one of them.
export default function FormulasListPage() {
    const [formulas, setFormulas] = useState<FormulaRead[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [toDelete, setToDelete] = useState<FormulaRead | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const load = () => {
        setLoading(true);
        setError(null);
        return getFormulas({ schoolId: getOrgConfig().schoolId })
            .then(setFormulas)
            .catch((err) => setError(getApiErrorMessage(err, "Error al cargar las fórmulas")))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load();
    }, []);

    const rows = useMemo(() => {
        const text = search.trim().toLowerCase();
        if (!text) return formulas;
        return formulas.filter(
            (formula) =>
                formula.formula_id.toLowerCase().includes(text) ||
                formula.name.toLowerCase().includes(text) ||
                formula.expression.toLowerCase().includes(text),
        );
    }, [formulas, search]);

    const handleDelete = async () => {
        if (!toDelete) return;
        try {
            setDeleteLoading(true);
            setDeleteError(null);
            await deleteFormula({ schoolId: getOrgConfig().schoolId, formulaId: toDelete.formula_id });
            await load();
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "Error al eliminar la fórmula"));
        } finally {
            setDeleteLoading(false);
            setToDelete(null);
        }
    };

    return (
        <>
            <PageTitle title="Fórmulas de periodos" />
            <div className="mt-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                            <label className="input input-sm w-full sm:w-72">
                                <span className="iconify lucide--search text-base-content/50 size-4"></span>
                                <input
                                    type="search"
                                    placeholder="Buscar por clave, nombre o fórmula"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </label>
                            <Link href={formulaCreatePath()} className="btn btn-primary">
                                <span className="iconify lucide--plus size-5"></span>
                                Nueva fórmula
                            </Link>
                        </div>

                        <ErrorAlert message={deleteError} />

                        {loading && formulas.length === 0 ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message="Cargando fórmulas..." />
                            </div>
                        ) : error ? (
                            <ErrorAlert message={error} />
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="table-zebra table w-full">
                                    <thead>
                                        <tr>
                                            <th>Clave</th>
                                            <th>Nombre</th>
                                            <th>Calcula</th>
                                            <th>Lee otras materias</th>
                                            <th>Periodos que la usan</th>
                                            <th>Modificada</th>
                                            <th className="text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="text-base-content/60 py-12 text-center">
                                                    {search
                                                        ? "Ninguna fórmula coincide con la búsqueda"
                                                        : "No hay fórmulas registradas"}
                                                </td>
                                            </tr>
                                        ) : (
                                            rows.map((formula) => (
                                                <tr key={formula.formula_id}>
                                                    <td className="font-mono text-sm">{formula.formula_id}</td>
                                                    <td className="min-w-48">
                                                        <div className="font-medium">{formula.name}</div>
                                                        {formula.description && (
                                                            <div className="text-base-content/60 text-sm">
                                                                {formula.description}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <div className="flex flex-wrap gap-1">
                                                            {sortFields(formula.outputs ?? []).map((code) => (
                                                                <span
                                                                    key={code}
                                                                    className="badge badge-sm badge-soft badge-primary"
                                                                    title={fieldLabel(code)}>
                                                                    {code}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </td>
                                                    <td className="font-mono text-xs">
                                                        {(formula.external_subjects ?? []).join(", ") || (
                                                            <span className="text-base-content/50 font-sans">—</span>
                                                        )}
                                                    </td>
                                                    <td className="text-sm">
                                                        {formula.terms.length === 0 ? (
                                                            <span className="text-base-content/50">Ninguno</span>
                                                        ) : (
                                                            <ul className="space-y-0.5">
                                                                {formula.terms.map((term) => (
                                                                    <li
                                                                        key={`${term.academic_year_id}-${term.academic_stage_id}-${term.term_id}`}>
                                                                        {term.description || term.term_id}{" "}
                                                                        <span className="text-base-content/60">
                                                                            · {term.academic_year_id} ·{" "}
                                                                            {term.academic_stage_id}
                                                                        </span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </td>
                                                    <td className="text-sm whitespace-nowrap">
                                                        {formatTimestamp(formula.modified)}
                                                    </td>
                                                    <td>
                                                        <div className="flex justify-end gap-1">
                                                            <Link
                                                                href={formulaEditPath(formula.formula_id)}
                                                                className="btn btn-ghost btn-xs"
                                                                title="Editar">
                                                                <span className="iconify lucide--pencil size-4"></span>
                                                            </Link>
                                                            <button
                                                                className="btn btn-ghost btn-xs text-error"
                                                                title={
                                                                    formula.terms.length
                                                                        ? "No se puede eliminar: la usan periodos"
                                                                        : "Eliminar"
                                                                }
                                                                disabled={formula.terms.length > 0}
                                                                onClick={() => setToDelete(formula)}>
                                                                <span className="iconify lucide--trash-2 size-4"></span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>
            <DeleteConfirmationModal
                isOpen={!!toDelete}
                onClose={() => setToDelete(null)}
                onConfirm={handleDelete}
                title="Eliminar fórmula"
                message="¿Eliminar esta fórmula del catálogo?"
                itemName={toDelete ? `${toDelete.formula_id} · ${toDelete.name}` : null}
                loading={deleteLoading}
            />
        </>
    );
}
