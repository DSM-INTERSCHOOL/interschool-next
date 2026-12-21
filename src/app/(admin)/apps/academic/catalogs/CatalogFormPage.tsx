"use client";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";

import { CatalogConfig } from "./config";
import { useCatalogForm } from "./hooks";

interface CatalogFormPageProps {
    config: CatalogConfig;
    itemId?: string;
}

export default function CatalogFormPage({ config, itemId }: CatalogFormPageProps) {
    const { formData, updateFormField, loading, saveLoading, error, saveError, handleSave } = useCatalogForm(
        config,
        itemId,
    );

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando..." />
            </div>
        );
    }

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                {error && (
                    <div className="alert alert-error mb-4">
                        <span className="iconify lucide--alert-circle size-6"></span>
                        <div>{error}</div>
                    </div>
                )}
                {saveError && (
                    <div className="alert alert-error mb-4">
                        <span className="iconify lucide--alert-circle size-6"></span>
                        <div>{saveError}</div>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="form-control">
                        <label className="label">
                            <span className="label-text">ID</span>
                        </label>
                        <input
                            type="text"
                            className="input input-bordered w-full"
                            value={formData.id}
                            onChange={(e) => updateFormField("id", e.target.value)}
                            placeholder={config.idPlaceholder}
                            disabled={!!itemId}
                        />
                        {itemId && (
                            <span className="text-base-content/60 mt-1 text-xs">El ID no se puede modificar.</span>
                        )}
                    </div>

                    <div className="form-control">
                        <label className="label">
                            <span className="label-text">Orden</span>
                        </label>
                        <input
                            type="number"
                            min={0}
                            className="input input-bordered w-full"
                            value={formData.index}
                            onChange={(e) => updateFormField("index", e.target.value)}
                            placeholder="Orden en listas y reportes (opcional)"
                        />
                    </div>

                    <div className="form-control md:col-span-2">
                        <label className="label">
                            <span className="label-text">Nombre</span>
                        </label>
                        <input
                            type="text"
                            className="input input-bordered w-full"
                            value={formData.name}
                            onChange={(e) => updateFormField("name", e.target.value)}
                            placeholder={config.namePlaceholder}
                        />
                    </div>
                </div>

                <div className="mt-6 flex justify-end gap-2">
                    <Link href={config.basePath} className="btn btn-ghost">
                        Cancelar
                    </Link>
                    <button className="btn btn-primary" onClick={handleSave} disabled={saveLoading}>
                        {saveLoading ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : itemId ? (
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
