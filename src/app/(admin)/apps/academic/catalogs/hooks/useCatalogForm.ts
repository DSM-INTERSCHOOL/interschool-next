import { useEffect, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { CatalogFormData } from "@/interfaces/IAcademicCatalog";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { createCatalogItem, getCatalogItem, updateCatalogItem } from "@/services/academicCatalog.service";

import { CatalogConfig } from "../config";

export const useCatalogForm = (config: CatalogConfig, itemId?: string) => {
    const router = useRouter();

    const [formData, setFormData] = useState<CatalogFormData>({ id: "", name: "", index: "" });
    const [loading, setLoading] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (!itemId) return;
        const load = async () => {
            try {
                setLoading(true);
                const { schoolId } = getOrgConfig();
                const item = await getCatalogItem({ schoolId, catalog: config.key, id: itemId });
                setFormData({ id: item.id, name: item.name ?? "", index: item.index });
            } catch (err) {
                setError(getApiErrorMessage(err, "Error al cargar el registro"));
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [itemId, config.key]);

    const updateFormField = <K extends keyof CatalogFormData>(field: K, value: CatalogFormData[K]) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
    };

    const validate = (): boolean => {
        if (!itemId && !formData.id.trim()) {
            setSaveError("El ID es requerido");
            return false;
        }
        if (!formData.name.trim()) {
            setSaveError("El nombre es requerido");
            return false;
        }
        if (formData.index.trim() && !/^\d+$/.test(formData.index.trim())) {
            setSaveError("El índice debe ser un número entero");
            return false;
        }
        return true;
    };

    const handleSave = async () => {
        try {
            setSaveLoading(true);
            setSaveError(null);
            if (!validate()) return;

            const { schoolId } = getOrgConfig();
            if (itemId) {
                await updateCatalogItem({ schoolId, catalog: config.key, id: itemId, dto: formData });
            } else {
                await createCatalogItem({ schoolId, catalog: config.key, dto: formData });
            }
            router.push(config.basePath);
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar"));
        } finally {
            setSaveLoading(false);
        }
    };

    return { formData, updateFormField, loading, saveLoading, error, saveError, handleSave };
};
