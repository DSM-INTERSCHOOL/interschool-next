import { useEffect, useMemo, useState } from "react";

import { getApiErrorMessage } from "@/lib/apiError";
import { CoreCatalogKey, CoreCatalogRow, getCoreCatalogRows } from "@/services/coreCatalog.service";
import { getCampuses } from "@/services/group-student.service";

import { SelectOption } from "../../hooks/useAcademicOptions";
import { CoreCatalogConfig, OptionSource, STATUS_OPTIONS } from "../config";

// An option with its parent's id: the stage of a program, the program of a
// modality.
export interface CoreOption extends SelectOption {
    parent?: string;
    // its campuses (planteles), for the campuses of the records under it
    campusIds?: number[];
}

export type CoreOptions = Record<OptionSource, CoreOption[]>;

const CATALOG_OF: Partial<Record<OptionSource, { catalog: CoreCatalogKey; key: string; parent?: string }>> = {
    stages: { catalog: "academic-stages", key: "academic_stage_key" },
    programs: { catalog: "academic-programs", key: "academic_program_key", parent: "academic_stage_id" },
    modalities: { catalog: "academic-modalities", key: "academic_modality_key", parent: "academic_program_id" },
};

const label = (key: unknown, description: unknown) => (description ? `${key} — ${description}` : String(key));

const toOptions = (rows: CoreCatalogRow[], key: string, parent?: string): CoreOption[] =>
    rows.map((row) => ({
        value: String(row.id),
        label: label(row[key], row.description),
        parent: parent && row[parent] != null ? String(row[parent]) : undefined,
        campusIds: Array.isArray(row.campus_ids) ? (row.campus_ids as number[]) : undefined,
    }));

const EMPTY: CoreOptions = { stages: [], programs: [], modalities: [], campuses: [], status: STATUS_OPTIONS };

// The options of every select and column of the catalog.
export const useCoreCatalogOptions = (config: CoreCatalogConfig) => {
    const sources = useMemo(() => {
        const used = new Set<OptionSource>();
        config.fields.forEach((field) => field.source && used.add(field.source));
        config.columns.forEach((column) => column.source && used.add(column.source));
        return [...used].sort();
    }, [config]);
    const sourcesKey = sources.join(",");

    const [options, setOptions] = useState<CoreOptions>(EMPTY);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                setLoading(true);
                setError(null);
                const loaded: CoreOptions = { ...EMPTY };
                await Promise.all(
                    sourcesKey.split(",").map(async (name) => {
                        const source = name as OptionSource;
                        if (source === "campuses") {
                            const campuses = await getCampuses({ all: true });
                            loaded.campuses = campuses.map((campus) => ({
                                value: String(campus.id),
                                label: label(campus.campus_key, campus.name),
                            }));
                            return;
                        }
                        const spec = CATALOG_OF[source];
                        if (!spec) return;
                        loaded[source] = toOptions(await getCoreCatalogRows(spec.catalog), spec.key, spec.parent);
                    }),
                );
                if (!cancelled) setOptions(loaded);
            } catch (err) {
                if (!cancelled) setError(getApiErrorMessage(err, "Error al cargar los catálogos relacionados"));
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [sourcesKey]);

    return { options, loading, error };
};
