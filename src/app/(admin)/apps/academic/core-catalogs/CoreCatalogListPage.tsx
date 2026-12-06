"use client";

import { useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { getApiErrorMessage } from "@/lib/apiError";

import { ErrorAlert } from "../components/FormFields";
import { Pagination } from "../components/Pagination";
import { CoreCatalogConfig } from "./config";
import { cellText, useCoreCatalogList, useCoreCatalogOptions } from "./hooks";

export default function CoreCatalogListPage({ config }: { config: CoreCatalogConfig }) {
    const { options, error: optionsError } = useCoreCatalogOptions(config);
    // (with a single campus, its column says nothing)
    const columns = config.columns.filter((column) => column.source !== "campuses" || options.campuses.length > 1);
    const {
        items,
        totalItems,
        search,
        setSearch,
        page,
        setPage,
        pageSize,
        setPageSize,
        totalPages,
        loading,
        error,
        removeItem,
    } = useCoreCatalogList(config, options);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const itemToDelete = items.find((item) => item.id === deleteId) ?? null;

    const handleDelete = async () => {
        if (deleteId === null) return;
        try {
            setDeleteLoading(true);
            setDeleteError(null);
            await removeItem(deleteId);
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "Error al eliminar el registro"));
        } finally {
            setDeleteId(null);
            setDeleteLoading(false);
        }
    };

    const firstLoad = loading && totalItems === 0;
    const columnCount = config.columns.length + 1;

    return (
        <>
            <PageTitle title={config.title} />
            <div className="mt-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                            <label className="input input-sm flex w-full items-center gap-2 sm:w-72">
                                <span className="iconify lucide--search text-base-content/50 size-4 shrink-0"></span>
                                <input
                                    type="text"
                                    placeholder="Buscar"
                                    className="grow"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    onKeyDown={(e) => e.key === "Escape" && setSearch("")}
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => setSearch("")}
                                        className="text-base-content/50 hover:text-base-content flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full"
                                        title="Cancelar búsqueda"
                                        aria-label="Cancelar búsqueda">
                                        <span className="iconify lucide--x size-3.5"></span>
                                    </button>
                                )}
                            </label>
                            <Link href={`${config.basePath}/create`} className="btn btn-primary">
                                <span className="iconify lucide--plus size-5"></span>
                                {config.newLabel}
                            </Link>
                        </div>

                        <ErrorAlert message={deleteError} />
                        <ErrorAlert message={optionsError} />

                        {firstLoad ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message={`Cargando ${config.title.toLowerCase()}...`} />
                            </div>
                        ) : error ? (
                            <ErrorAlert message={error} />
                        ) : totalItems === 0 ? (
                            <div className="py-16 text-center">
                                <span
                                    className={`iconify ${config.emptyIcon} text-base-content/20 mb-4 size-24`}></span>
                                <h3 className="text-base-content mb-2 text-xl font-medium">
                                    No hay {config.title.toLowerCase()}
                                </h3>
                                <p className="text-base-content/60 mb-6">Agrega el primer registro para comenzar</p>
                                <Link href={`${config.basePath}/create`} className="btn btn-primary btn-sm">
                                    <span className="iconify lucide--plus size-4"></span>
                                    {config.newLabel}
                                </Link>
                            </div>
                        ) : (
                            <>
                                <div className="overflow-x-auto">
                                    <table className="table-zebra table w-full">
                                        <thead>
                                            <tr>
                                                {columns.map((column) => (
                                                    <th key={column.field}>{column.label}</th>
                                                ))}
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.length === 0 ? (
                                                <tr>
                                                    <td
                                                        colSpan={columnCount}
                                                        className="text-base-content/60 py-8 text-center">
                                                        Sin resultados para &quot;{search}&quot;
                                                    </td>
                                                </tr>
                                            ) : (
                                                items.map((item) => (
                                                    <tr key={item.id}>
                                                        {columns.map((column) => (
                                                            <td
                                                                key={column.field}
                                                                className={column.mono ? "font-mono text-sm" : ""}>
                                                                {cellText(item, column.field, column.source, options)}
                                                            </td>
                                                        ))}
                                                        <td>
                                                            <div className="flex justify-end gap-1">
                                                                <Link
                                                                    href={`${config.basePath}/${item.id}`}
                                                                    className="btn btn-ghost btn-xs"
                                                                    title="Editar">
                                                                    <span className="iconify lucide--pencil size-4"></span>
                                                                </Link>
                                                                <button
                                                                    className="btn btn-ghost btn-xs text-error"
                                                                    title="Eliminar"
                                                                    onClick={() => setDeleteId(item.id)}>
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

                                <Pagination
                                    page={page}
                                    totalPages={totalPages}
                                    pageSize={pageSize}
                                    loading={loading}
                                    onPageChange={setPage}
                                    onPageSizeChange={setPageSize}
                                />
                            </>
                        )}
                    </div>
                </div>
            </div>

            <DeleteConfirmationModal
                isOpen={deleteId !== null}
                onClose={() => setDeleteId(null)}
                onConfirm={handleDelete}
                title={`Eliminar ${config.singular}`}
                message={`¿Estás seguro de que deseas eliminar este registro de ${config.title.toLowerCase()}? No se puede eliminar si otros registros lo usan.`}
                itemName={
                    itemToDelete
                        ? [itemToDelete[config.keyField], itemToDelete[config.descriptionField]]
                              .filter(Boolean)
                              .join(" — ")
                        : undefined
                }
                loading={deleteLoading}
            />
        </>
    );
}
