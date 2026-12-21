"use client";

import { useCallback, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import DeleteConfirmationModal from "@/components/DeleteConfirmationModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { getApiErrorMessage } from "@/lib/apiError";

import { CampusField } from "../components/CampusField";
import { ErrorAlert } from "../components/FormFields";
import { Pagination } from "../components/Pagination";
import { ToolbarSelect } from "../components/ToolbarSelect";
import { inCampus, useCampusSelection } from "../hooks/useCampuses";
import { CoreCatalogConfig } from "./config";
import { cellText, useCoreCatalogList, useCoreCatalogOptions } from "./hooks";

// A filter's empty choice, by its options.
const ALL: Partial<Record<string, string>> = {
    stages: "Todos los niveles",
    programs: "Todos los programas",
    modalities: "Todas las modalidades",
};

export default function CoreCatalogListPage({ config }: { config: CoreCatalogConfig }) {
    const { options, error: optionsError } = useCoreCatalogOptions(config);
    // (with a single campus, its column says nothing)
    const columns = config.columns.filter((column) => column.source !== "campuses" || options.campuses.length > 1);

    // The list's filters (config.listFilters): the campus first (not asked
    // with a single one or when the stage says it), then each select, offered
    // once the one before is chosen and it has options in the campus.
    const filtersOn = !!config.listFilters?.length;
    const campus = useCampusSelection();
    const campusFilter = filtersOn ? campus.filter : undefined;
    const [filterValues, setFilterValues] = useState<Record<string, string>>({});
    const filterFields = (config.listFilters ?? [])
        .map((name) => config.fields.find((field) => field.name === name))
        .filter((field) => !!field?.source);
    const filterOptions = (index: number) => {
        const field = filterFields[index]!;
        const parent = field.filterBy ? filterValues[field.filterBy] : undefined;
        return options[field.source!].filter(
            (option) => (!field.filterBy || option.parent === parent) && inCampus(option.campusIds, campusFilter),
        );
    };
    const shownFilters = filterFields.filter(
        (field, index) =>
            index === 0 || (!!filterValues[filterFields[index - 1]!.name] && filterOptions(index).length > 0),
    );
    const changeFilter = (name: string, value: string) => {
        const index = filterFields.findIndex((field) => field?.name === name);
        const next: Record<string, string> = {};
        filterFields.slice(0, index).forEach((field) => (next[field!.name] = filterValues[field!.name] ?? ""));
        next[name] = value;
        setFilterValues(next);
        setPage(1);
    };
    // A virtual filter (not in the row: a modality's stage) through the field
    // it narrows: the row's program is of that stage.
    const matches = useCallback(
        (row: Record<string, unknown>, name: string, value: string) => {
            const field = config.fields.find((other) => other.name === name);
            if (!field?.virtual) return String(row[name]) === value;
            const child = config.fields.find((other) => other.filterBy === name);
            if (!child?.source) return true;
            return options[child.source].find((option) => option.value === String(row[child.name]))?.parent === value;
        },
        [config.fields, options],
    );
    const keep = useCallback(
        (row: Record<string, unknown>) =>
            inCampus(Array.isArray(row.campus_ids) ? (row.campus_ids as number[]) : undefined, campusFilter) &&
            Object.entries(filterValues).every(([name, value]) => !value || matches(row, name, value)),
        [campusFilter, filterValues, matches],
    );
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
    } = useCoreCatalogList(config, options, filtersOn ? keep : undefined);
    const campusPending = campusFilter === "";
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
                            <label className="input input-sm flex w-full items-center gap-2 sm:w-96">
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

                        {filtersOn && (
                            <div className="mb-4 flex flex-wrap items-end gap-2">
                                <CampusField
                                    campus={campus}
                                    compact
                                    onChange={() => changeFilter(filterFields[0]!.name, "")}
                                />
                                {shownFilters.map((field) => {
                                    const index = filterFields.indexOf(field);
                                    return (
                                        <ToolbarSelect
                                            key={field!.name}
                                            label={field!.label}
                                            value={filterValues[field!.name] ?? ""}
                                            options={filterOptions(index)}
                                            onChange={(value) => changeFilter(field!.name, value)}
                                            placeholder={ALL[field!.source!] ?? `Todos (${field!.label.toLowerCase()})`}
                                        />
                                    );
                                })}
                            </div>
                        )}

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
                                                        {campusPending
                                                            ? `Elige el plantel para ver los ${config.title.toLowerCase()}.`
                                                            : search
                                                              ? `Sin resultados para "${search}"`
                                                              : "Sin registros con estos filtros"}
                                                    </td>
                                                </tr>
                                            ) : (
                                                items.map((item) => (
                                                    <tr key={item.id}>
                                                        {columns.map((column) => (
                                                            <td
                                                                key={column.field}
                                                                className={column.mono ? "font-mono text-sm" : ""}>
                                                                {column.image ? (
                                                                    item[column.field] ? (
                                                                        <img
                                                                            src={String(item[column.field])}
                                                                            alt={`${column.label} de ${String(item[config.descriptionField] ?? "")}`}
                                                                            className="h-8 max-w-24 object-contain"
                                                                        />
                                                                    ) : (
                                                                        <span className="text-base-content/40 text-xs">
                                                                            —
                                                                        </span>
                                                                    )
                                                                ) : (
                                                                    cellText(item, column.field, column.source, options)
                                                                )}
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
