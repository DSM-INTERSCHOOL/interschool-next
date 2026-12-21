"use client";

import { useState } from "react";

import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { PeopleKind, PersonRow } from "@/interfaces/IPeople";

import { ErrorAlert } from "../../academic/components/FormFields";
import { ToolbarSelect } from "../../academic/components/ToolbarSelect";
import { PersonFormModal } from "./PersonFormModal";
import { PER_PAGE, usePeopleCatalog } from "./usePeopleCatalog";

const STATUS_BADGES: Record<string, string> = {
    ACTIVO: "badge-success",
    ALTA: "badge-success",
    BLOQUEADO: "badge-warning",
    INACTIVO: "badge-ghost",
    BAJA: "badge-ghost",
    CANCELADO: "badge-error",
};

const names = (ids: number[], labels: Map<number, string>) =>
    ids
        .map((id) => labels.get(id))
        .filter(Boolean)
        .join(", ");

/**
 * A catalog of people (users now; students and teachers later): the list
 * with its filters and the form of one. What it shows and edits is the
 * kind's (core's meta): its data, and roles and campuses and stages when
 * the kind has them.
 */
export function PeopleCatalog({ kind }: { kind: PeopleKind }) {
    const catalog = usePeopleCatalog(kind);
    const { meta, roles, campuses, stages, manyCampuses, query, filter, goTo, page, loading, error } = catalog;
    // the person edited (null: a new one; undefined: none)
    const [editing, setEditing] = useState<PersonRow | null | undefined>(undefined);

    if (!meta) {
        return error ? (
            <div className="mt-6">
                <ErrorAlert message={error} />
            </div>
        ) : (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando catálogo..." />
            </div>
        );
    }

    const listed = meta.fields.filter((field) => field.list);
    const scopesCampus = meta.scopes.includes("campus") && manyCampuses;
    const scopesStage = meta.scopes.includes("academic_stage");
    const rows = page?.data ?? [];
    const total = page?.total ?? 0;
    const pages = Math.max(1, Math.ceil(total / PER_PAGE));
    const current = query.page ?? 1;
    const number = (value: string) => (value ? Number(value) : undefined);
    const columns = 4 + listed.length + (meta.roles ? 1 : 0) + (scopesCampus || scopesStage ? 1 : 0);

    return (
        <>
            <PageTitle title={`Catálogo de ${meta.label.toLowerCase()}`} />
            <div className="card bg-base-100 mt-6 shadow-lg">
                <div className="card-body">
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                        <div className="flex w-full flex-wrap items-end gap-2 lg:w-auto">
                            <label className="input grow sm:max-w-xs">
                                <span className="iconify lucide--search text-base-content/60 size-4"></span>
                                <input
                                    type="search"
                                    placeholder="Nombre, clave o correo"
                                    defaultValue={query.search}
                                    onChange={(e) => filter({ search: e.target.value })}
                                />
                            </label>
                            <ToolbarSelect
                                label="Estatus"
                                value={query.status ?? ""}
                                options={meta.statuses.map((status) => ({ value: status, label: status }))}
                                onChange={(value) => filter({ status: value })}
                                placeholder="Todos"
                            />
                            {meta.roles && (
                                <ToolbarSelect
                                    label="Rol"
                                    value={String(query.role_id ?? "")}
                                    options={roles.map((role) => ({ value: String(role.id), label: role.name }))}
                                    onChange={(value) => filter({ role_id: number(value) })}
                                    placeholder="Todos los roles"
                                />
                            )}
                            {scopesCampus && (
                                <ToolbarSelect
                                    label="Plantel"
                                    value={String(query.campus_id ?? "")}
                                    options={campuses.map((campus) => ({
                                        value: String(campus.id),
                                        label: campus.name || campus.campus_key,
                                    }))}
                                    onChange={(value) => filter({ campus_id: number(value) })}
                                    placeholder="Todos los planteles"
                                />
                            )}
                            {scopesStage && (
                                <ToolbarSelect
                                    label="Nivel"
                                    value={String(query.stage_id ?? "")}
                                    options={stages.map((stage) => ({
                                        value: String(stage.id),
                                        label: stage.description || stage.academic_stage_key,
                                    }))}
                                    onChange={(value) => filter({ stage_id: number(value) })}
                                    placeholder="Todos los niveles"
                                />
                            )}
                        </div>
                        <button className="btn btn-primary" onClick={() => setEditing(null)}>
                            <span className="iconify lucide--plus size-5"></span>
                            Nuevo {meta.singular}
                        </button>
                    </div>

                    <ErrorAlert message={error} />

                    <div className="overflow-x-auto">
                        <table className="table-zebra table w-full">
                            <thead>
                                <tr>
                                    <th>Clave</th>
                                    <th>Nombre</th>
                                    {listed.map((field) => (
                                        <th key={field.name}>{field.label}</th>
                                    ))}
                                    <th>Estatus</th>
                                    {meta.roles && <th>Roles</th>}
                                    {(scopesCampus || scopesStage) && (
                                        <th>{scopesCampus ? "Planteles · niveles" : "Niveles"}</th>
                                    )}
                                    <th className="text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading && rows.length === 0 ? (
                                    <tr>
                                        <td colSpan={columns} className="py-12">
                                            <div className="flex justify-center">
                                                <LoadingSpinner message="Cargando..." />
                                            </div>
                                        </td>
                                    </tr>
                                ) : rows.length === 0 ? (
                                    <tr>
                                        <td colSpan={columns} className="text-base-content/60 py-12 text-center">
                                            No hay {meta.label.toLowerCase()} que coincidan
                                        </td>
                                    </tr>
                                ) : (
                                    rows.map((person) => (
                                        <tr key={person.person_id} className={loading ? "opacity-60" : undefined}>
                                            <td className="font-mono text-xs whitespace-nowrap">
                                                {person.person_internal_id}
                                                {meta.credential && !person.has_credential && (
                                                    <span
                                                        className="iconify lucide--key-round text-warning ml-1 inline-block size-3.5 align-middle"
                                                        title="Sin contraseña en el nuevo modelo"></span>
                                                )}
                                            </td>
                                            <td className="min-w-48">{person.name}</td>
                                            {listed.map((field) => (
                                                <td key={field.name} className="text-sm">
                                                    {String(person[field.name] ?? "") || (
                                                        <span className="text-base-content/40">—</span>
                                                    )}
                                                </td>
                                            ))}
                                            <td>
                                                <span
                                                    className={`badge badge-sm badge-soft ${STATUS_BADGES[person.status] ?? "badge-ghost"}`}>
                                                    {person.status || "—"}
                                                </span>
                                            </td>
                                            {meta.roles && (
                                                <td className="min-w-40 text-sm">
                                                    {names(person.role_ids, catalog.roleName) || (
                                                        <span className="text-base-content/40">Sin roles</span>
                                                    )}
                                                </td>
                                            )}
                                            {(scopesCampus || scopesStage) && (
                                                <td className="min-w-48 text-sm">
                                                    {scopesCampus && (
                                                        <div>
                                                            {names(person.campus_ids, catalog.campusName) || (
                                                                <span className="text-base-content/40">
                                                                    Sin planteles
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                    <div className="text-base-content/60">
                                                        {names(person.stage_ids, catalog.stageName) || "Sin niveles"}
                                                    </div>
                                                </td>
                                            )}
                                            <td>
                                                <div className="flex justify-end">
                                                    <button
                                                        className="btn btn-ghost btn-xs"
                                                        title="Editar"
                                                        onClick={() => setEditing(person)}>
                                                        <span className="iconify lucide--pencil size-4"></span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="text-base-content/60">
                            {total} {total === 1 ? meta.singular : meta.label.toLowerCase()}
                        </span>
                        {pages > 1 && (
                            <div className="join">
                                <button
                                    className="btn btn-sm join-item"
                                    disabled={current <= 1}
                                    onClick={() => goTo(current - 1)}>
                                    «
                                </button>
                                <span className="btn btn-sm join-item pointer-events-none">
                                    {current} / {pages}
                                </span>
                                <button
                                    className="btn btn-sm join-item"
                                    disabled={current >= pages}
                                    onClick={() => goTo(current + 1)}>
                                    »
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {editing !== undefined && (
                <PersonFormModal
                    // a new form for each person
                    key={editing?.person_id ?? "new"}
                    catalog={catalog}
                    person={editing}
                    onClose={() => setEditing(undefined)}
                    onSaved={() => {
                        setEditing(undefined);
                        catalog.refresh();
                    }}
                />
            )}
        </>
    );
}
