"use client";

import { useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { getApiErrorMessage } from "@/lib/apiError";

import { Pagination } from "../components/Pagination";
import { formatDateTime } from "../lib/format";
import { CatalogConfig } from "./config";
import { useCatalogList } from "./hooks";

export default function CatalogListPage({ config }: { config: CatalogConfig }) {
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
        move,
        moving,
        moveError,
    } = useCatalogList(config.key, config.orderable);
    // the order is changed on the whole catalog, not on a search's results
    const canMove = !!config.orderable && !search.trim() && !moving;
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const itemToDelete = items.find((item) => item.id === deleteId) ?? null;

    const handleDelete = async () => {
        if (deleteId === null) return;
        try {
            setDeleteLoading(true);
            setDeleteError(null);
            await removeItem(deleteId);
            setDeleteId(null);
        } catch (err) {
            setDeleteError(getApiErrorMessage(err, "Error al eliminar el registro"));
            setDeleteId(null);
        } finally {
            setDeleteLoading(false);
        }
    };

    const firstLoad = loading && totalItems === 0;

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
                                    placeholder="Buscar por ID o nombre"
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

                        {moveError && (
                            <div className="alert alert-error mb-4">
                                <span className="iconify lucide--alert-circle size-6"></span>
                                <div>{moveError}</div>
                            </div>
                        )}
                        {config.orderable && totalItems > 1 && (
                            <p className="text-base-content/60 mb-2 text-sm">
                                El orden es en el que salen en los concentrados y listas: cámbialo con las flechas
                                {search.trim() ? " (sin búsqueda)" : ""}. Los reportes lo toman en unos minutos.
                            </p>
                        )}

                        {deleteError && (
                            <div className="alert alert-error mb-4">
                                <span className="iconify lucide--alert-circle size-6"></span>
                                <div>{deleteError}</div>
                            </div>
                        )}

                        {firstLoad ? (
                            <div className="flex justify-center py-16">
                                <LoadingSpinner message={`Cargando ${config.title.toLowerCase()}...`} />
                            </div>
                        ) : error ? (
                            <div className="alert alert-error">
                                <span className="iconify lucide--alert-circle size-6"></span>
                                <div>{error}</div>
                            </div>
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
                                                <th>ID</th>
                                                <th>Nombre</th>
                                                <th>
                                                    <span className="inline-flex items-center gap-2">
                                                        Orden
                                                        {moving && (
                                                            <span
                                                                className="loading loading-spinner loading-xs"
                                                                title="Guardando el orden"></span>
                                                        )}
                                                    </span>
                                                </th>
                                                <th>Creación</th>
                                                <th>Última actualización</th>
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.length === 0 ? (
                                                <tr>
                                                    <td colSpan={6} className="text-base-content/60 py-8 text-center">
                                                        Sin resultados para &quot;{search}&quot;
                                                    </td>
                                                </tr>
                                            ) : (
                                                items.map((item, index) => (
                                                    <tr key={item.id}>
                                                        <td className="font-mono text-sm">{item.id}</td>
                                                        <td>{item.name}</td>
                                                        <td>
                                                            {config.orderable ? (
                                                                <div className="flex items-center gap-1">
                                                                    <span className="w-5 text-right tabular-nums">
                                                                        {item.index || "—"}
                                                                    </span>
                                                                    <div className="flex items-center">
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-ghost btn-xs btn-square"
                                                                            title="Subir"
                                                                            aria-label={`Subir ${item.name}`}
                                                                            disabled={!canMove || index === 0}
                                                                            onClick={() => move(item.id, -1)}>
                                                                            <span className="iconify lucide--chevron-up size-4"></span>
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-ghost btn-xs btn-square"
                                                                            title="Bajar"
                                                                            aria-label={`Bajar ${item.name}`}
                                                                            disabled={
                                                                                !canMove || index === items.length - 1
                                                                            }
                                                                            onClick={() => move(item.id, 1)}>
                                                                            <span className="iconify lucide--chevron-down size-4"></span>
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                item.index || "—"
                                                            )}
                                                        </td>
                                                        <td className="text-base-content/70 text-sm whitespace-nowrap">
                                                            {formatDateTime(item.created)}
                                                        </td>
                                                        <td className="text-base-content/70 text-sm whitespace-nowrap">
                                                            {formatDateTime(item.modified)}
                                                        </td>
                                                        <td>
                                                            <div className="flex justify-end gap-1">
                                                                <Link
                                                                    href={`${config.basePath}/${encodeURIComponent(item.id)}`}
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

                                {!config.orderable && (
                                    <Pagination
                                        page={page}
                                        totalPages={totalPages}
                                        pageSize={pageSize}
                                        loading={loading}
                                        onPageChange={setPage}
                                        onPageSizeChange={setPageSize}
                                    />
                                )}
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
                message={`¿Estás seguro de que deseas eliminar este registro de ${config.title.toLowerCase()}?`}
                itemName={itemToDelete ? `${itemToDelete.id} — ${itemToDelete.name}` : undefined}
                loading={deleteLoading}
            />
        </>
    );
}
