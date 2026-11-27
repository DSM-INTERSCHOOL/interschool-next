"use client";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";

import { ErrorAlert, SelectField, TextField } from "../components/FormFields";
import { CoreCatalogConfig } from "./config";
import { useCoreCatalogForm, useCoreCatalogOptions } from "./hooks";

interface CoreCatalogFormPageProps {
    config: CoreCatalogConfig;
    itemId?: string;
}

export default function CoreCatalogFormPage({ config, itemId }: CoreCatalogFormPageProps) {
    const { options, loading: optionsLoading, error: optionsError } = useCoreCatalogOptions(config);
    const { values, setField, fieldOptions, isLocked, editing, loading, saveLoading, error, saveError, handleSave } =
        useCoreCatalogForm(config, options, itemId);

    if (loading || optionsLoading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando..." />
            </div>
        );
    }

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <ErrorAlert message={error} />
                <ErrorAlert message={optionsError} />
                <ErrorAlert message={saveError} />

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {config.fields.map((field) => {
                        const locked = isLocked(field);
                        // The key's hint only matters once it can't change; others always.
                        const hint =
                            field.createOnly && !locked && field.name === config.keyField ? undefined : field.hint;
                        const label = `${field.label}${field.required && !locked ? " *" : ""}`;
                        const className = field.wide ? "md:col-span-2" : undefined;
                        if (field.kind === "select") {
                            const narrowedBy = field.filterBy && !values[field.filterBy];
                            const parentLabel = config.fields.find((other) => other.name === field.filterBy)?.label;
                            return (
                                <SelectField
                                    key={field.name}
                                    label={label}
                                    value={values[field.name] ?? ""}
                                    options={fieldOptions(field)}
                                    onChange={(value) => setField(field.name, value)}
                                    placeholder={
                                        narrowedBy
                                            ? `Primero elige ${parentLabel?.toLowerCase()}`
                                            : (field.placeholder ?? "Selecciona una opción")
                                    }
                                    disabled={locked || !!narrowedBy}
                                    hint={hint}
                                    className={className}
                                />
                            );
                        }
                        return (
                            <TextField
                                key={field.name}
                                label={label}
                                type={field.kind === "number" ? "number" : "text"}
                                value={values[field.name] ?? ""}
                                onChange={(value) => setField(field.name, value)}
                                placeholder={field.placeholder}
                                disabled={locked}
                                hint={hint}
                                className={className}
                            />
                        );
                    })}
                </div>

                <div className="mt-6 flex justify-end gap-2">
                    <Link href={config.basePath} className="btn btn-ghost">
                        Cancelar
                    </Link>
                    <button className="btn btn-primary" onClick={handleSave} disabled={saveLoading || !!error}>
                        {saveLoading ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : editing ? (
                            "Actualizar"
                        ) : (
                            "Guardar"
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
