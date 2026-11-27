import { useEffect, useMemo, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { getApiErrorMessage } from "@/lib/apiError";
import { createCoreCatalogRow, getCoreCatalogRow, updateCoreCatalogRow } from "@/services/coreCatalog.service";

import { CoreCatalogConfig, CoreCatalogField } from "../config";
import { CoreOption, CoreOptions } from "./useCoreCatalogOptions";

type FormValues = Record<string, string>;

const emptyValues = (fields: CoreCatalogField[]): FormValues =>
    Object.fromEntries(fields.map((field) => [field.name, field.defaultValue ?? ""]));

// The value core expects: ids and numbers as numbers, blanks as null.
const toPayloadValue = (field: CoreCatalogField, value: string) => {
    const text = value.trim();
    if (!text) return null;
    if (field.kind === "number" || (field.kind === "select" && field.source !== "status")) return Number(text);
    return text;
};

export const useCoreCatalogForm = (config: CoreCatalogConfig, options: CoreOptions, itemId?: string) => {
    const router = useRouter();
    const editing = !!itemId;

    const [values, setValues] = useState<FormValues>(() => emptyValues(config.fields));
    const [loading, setLoading] = useState(editing);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (!itemId) return;
        let cancelled = false;
        const load = async () => {
            try {
                setLoading(true);
                const row = await getCoreCatalogRow(config.key, itemId);
                if (cancelled) return;
                setValues(
                    Object.fromEntries(
                        config.fields.map((field) => {
                            const value = row[field.name];
                            return [field.name, value === null || value === undefined ? "" : String(value)];
                        }),
                    ),
                );
            } catch (err) {
                if (!cancelled) setError(getApiErrorMessage(err, "Error al cargar el registro"));
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [itemId, config]);

    // A virtual field (only narrows other options) isn't in the row: on edit,
    // it comes from the parent of the option chosen in the field it narrows.
    const shownValues = useMemo(() => {
        const result = { ...values };
        config.fields.forEach((field) => {
            if (!field.filterBy || !field.source) return;
            const narrowing = config.fields.find((other) => other.name === field.filterBy);
            if (!narrowing?.virtual || result[narrowing.name]) return;
            const parent = options[field.source].find((option) => option.value === result[field.name])?.parent;
            if (parent) result[narrowing.name] = parent;
        });
        return result;
    }, [values, options, config.fields]);

    // Changing a field clears the ones it narrows (program → modality …).
    const setField = (name: string, value: string) => {
        setValues((prev) => {
            const next = { ...prev, [name]: value };
            const clear = (parent: string) =>
                config.fields
                    .filter((field) => field.filterBy === parent)
                    .forEach((field) => {
                        next[field.name] = "";
                        clear(field.name);
                    });
            clear(name);
            return next;
        });
    };

    const fieldOptions = (field: CoreCatalogField): CoreOption[] => {
        if (!field.source) return [];
        const all = options[field.source];
        if (!field.filterBy) return all;
        const parent = shownValues[field.filterBy];
        return parent ? all.filter((option) => option.parent === parent) : [];
    };

    const isLocked = (field: CoreCatalogField) => editing && !!field.createOnly;

    const validate = (): string | null => {
        for (const field of config.fields) {
            if (isLocked(field) || field.virtual) continue;
            const value = (values[field.name] ?? "").trim();
            if (field.required && !value) return `${field.label} es requerido`;
            if (field.kind === "number" && value && !/^-?\d+$/.test(value))
                return `${field.label} debe ser un número entero`;
        }
        return null;
    };

    const handleSave = async () => {
        const problem = validate();
        if (problem) {
            setSaveError(problem);
            return;
        }
        try {
            setSaveLoading(true);
            setSaveError(null);
            const body = Object.fromEntries(
                config.fields
                    .filter((field) => !field.virtual && !isLocked(field))
                    .map((field) => [field.name, toPayloadValue(field, values[field.name] ?? "")]),
            );
            if (itemId) await updateCoreCatalogRow(config.key, itemId, body);
            else await createCoreCatalogRow(config.key, body);
            router.push(config.basePath);
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar"));
        } finally {
            setSaveLoading(false);
        }
    };

    return {
        values: shownValues,
        setField,
        fieldOptions,
        isLocked,
        editing,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
    };
};
