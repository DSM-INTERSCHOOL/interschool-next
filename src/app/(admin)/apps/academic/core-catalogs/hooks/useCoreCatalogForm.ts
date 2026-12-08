import { useEffect, useMemo, useState } from "react";

import { useAppRouter as useRouter } from "@/hooks/useAppRouter";
import { getApiErrorMessage } from "@/lib/apiError";
import {
    createCoreCatalogRow,
    getCoreCatalogRow,
    removeCampusLogo,
    updateCoreCatalogRow,
    uploadCampusLogo,
} from "@/services/coreCatalog.service";

import { forgetCampuses } from "../../hooks/useCampuses";
import { logoProblem } from "../components/LogoField";
import { CoreCatalogConfig, CoreCatalogField } from "../config";
import { CoreOption, CoreOptions } from "./useCoreCatalogOptions";

type FormValues = Record<string, string>;

const emptyValues = (fields: CoreCatalogField[]): FormValues =>
    Object.fromEntries(fields.map((field) => [field.name, field.defaultValue ?? ""]));

// The value core expects: ids and numbers as numbers, blanks as null; the
// campuses (kept as "1,2"), a list of ids.
const toPayloadValue = (field: CoreCatalogField, value: string) => {
    const text = value.trim();
    if (field.kind === "campuses") return text ? text.split(",").map(Number) : [];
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
    // the logo chosen (uploaded on save) or the saved one taken away
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [logoRemoved, setLogoRemoved] = useState(false);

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
                            if (Array.isArray(value)) return [field.name, value.join(",")];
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

    // The campuses a record can be in: those of the records it hangs from
    // (all of them); none chosen yet, every campus of the school.
    const campusOptions = (field: CoreCatalogField): CoreOption[] => {
        let offered = options.campuses;
        for (const name of field.campusesOf ?? []) {
            const parentField = config.fields.find((other) => other.name === name);
            const chosen = shownValues[name];
            if (!parentField?.source || !chosen) continue;
            const theirs = options[parentField.source].find((option) => option.value === chosen)?.campusIds;
            if (theirs) offered = offered.filter((campus) => theirs.includes(Number(campus.value)));
        }
        return offered;
    };

    // Why a campus isn't offered: the label of the first record it hangs
    // from that isn't in it (null: it's offered).
    const campusBlocker = (field: CoreCatalogField, campusId: string): string | null => {
        for (const name of field.campusesOf ?? []) {
            const parentField = config.fields.find((other) => other.name === name);
            const chosen = shownValues[name];
            if (!parentField?.source || !chosen) continue;
            const theirs = options[parentField.source].find((option) => option.value === chosen)?.campusIds;
            if (theirs && !theirs.includes(Number(campusId))) return parentField.label;
        }
        return null;
    };

    // A parent changed: its campuses only (and, if it has one, that one).
    useEffect(() => {
        setValues((prev) => {
            let changed = false;
            const next = { ...prev };
            config.fields
                .filter((field) => field.kind === "campuses" && field.campusesOf?.length)
                .forEach((field) => {
                    const allowed = campusOptions(field).map((campus) => campus.value);
                    const current = (prev[field.name] ?? "").split(",").filter(Boolean);
                    let kept = current.filter((id) => allowed.includes(id));
                    if (kept.length === 0 && allowed.length === 1) kept = allowed;
                    if (kept.join(",") !== current.join(",")) {
                        next[field.name] = kept.join(",");
                        changed = true;
                    }
                });
            return changed ? next : prev;
        });
    }, [shownValues, options]);

    // Its campuses are known once the first record it hangs from is chosen.
    const campusesReady = (field: CoreCatalogField) => !field.campusesOf?.length || !!shownValues[field.campusesOf[0]];
    const manyCampuses = options.campuses.length > 1;

    // The campuses aren't asked with a single campus in the school (core ties
    // the record to that one on create, or leaves them as they are), nor, on
    // create, when the records it hangs from are in a single one: it's that
    // one, chosen by the effect above and sent all the same (the relation is
    // always saved). On edit they're shown, to see why no other can be added.
    const isHidden = (field: CoreCatalogField) =>
        field.kind === "campuses" &&
        (!manyCampuses || (!editing && campusesReady(field) && campusOptions(field).length === 1));
    const isSent = (field: CoreCatalogField) =>
        field.kind !== "logo" &&
        !field.virtual &&
        !isLocked(field) &&
        (!isHidden(field) || (field.kind === "campuses" && manyCampuses));

    const validate = (): string | null => {
        if (logoFile) {
            const problem = logoProblem(logoFile);
            if (problem) return problem;
        }
        for (const field of config.fields) {
            if (field.kind === "logo" || isLocked(field) || field.virtual || isHidden(field)) continue;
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
                    .filter(isSent)
                    .map((field) => [field.name, toPayloadValue(field, values[field.name] ?? "")]),
            );
            const saved = itemId
                ? await updateCoreCatalogRow(config.key, itemId, body)
                : await createCoreCatalogRow(config.key, body);
            if (config.key === "campuses") forgetCampuses();
            if (logoFile || logoRemoved) {
                try {
                    if (logoFile) await uploadCampusLogo(saved.id, logoFile);
                    else await removeCampusLogo(saved.id);
                } catch (err) {
                    // the rest is saved: stay (on its edit page, if it's new) to try the logo again
                    setSaveError(getApiErrorMessage(err, "Se guardó, pero no se pudo guardar el logo"));
                    if (!itemId) router.replace(`${config.basePath}/${saved.id}`);
                    return;
                }
            }
            router.push(config.basePath);
        } catch (err) {
            setSaveError(getApiErrorMessage(err, "Error al guardar"));
        } finally {
            setSaveLoading(false);
        }
    };

    const chooseLogo = (file: File | null) => {
        setLogoFile(file);
        setSaveError(file ? logoProblem(file) : null);
    };
    const removeLogo = () => {
        setLogoFile(null);
        setLogoRemoved(true);
    };

    return {
        values: shownValues,
        logoFile,
        logoRemoved,
        chooseLogo,
        removeLogo,
        setField,
        fieldOptions,
        isLocked,
        isHidden,
        campusOptions,
        campusBlocker,
        campusesReady,
        editing,
        loading,
        saveLoading,
        error,
        saveError,
        handleSave,
    };
};
