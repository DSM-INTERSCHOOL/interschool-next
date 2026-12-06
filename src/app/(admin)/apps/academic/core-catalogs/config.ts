import { CoreCatalogKey } from "@/services/coreCatalog.service";

// Screens of the catalogs that live in core: stages, programs, modalities and
// program years (grados). One list page and one form page read this config.

// Where a select field takes its options from.
export type OptionSource = "stages" | "programs" | "modalities" | "campuses" | "status";

export interface CoreCatalogField {
    name: string; // field of the core row
    label: string;
    // campuses: the campuses (planteles) it is in, as checkboxes (not shown
    // with a single campus: core ties it to that one)
    kind: "text" | "number" | "select" | "campuses";
    source?: OptionSource; // for selects
    required?: boolean;
    createOnly?: boolean; // core doesn't let it change once created
    // Options limited to the ones whose parent is this field's value
    // (a program of the chosen stage, a modality of the chosen program).
    filterBy?: string;
    // Only narrows another field's options; not sent to core.
    virtual?: boolean;
    defaultValue?: string;
    placeholder?: string;
    hint?: string;
    wide?: boolean; // spans both columns
    // campuses: only those of the records chosen in these fields (a program
    // only where its stage is; a grade where its stage, program and modality)
    campusesOf?: string[];
}

export interface CoreCatalogColumn {
    label: string;
    field: string;
    source?: OptionSource; // shows the option's label instead of the id
    mono?: boolean;
}

export interface CoreCatalogConfig {
    key: CoreCatalogKey;
    basePath: string;
    title: string; // "Niveles"
    singular: string; // "nivel"
    newLabel: string; // "Nuevo Nivel"
    emptyIcon: string;
    keyField: string;
    descriptionField: string;
    fields: CoreCatalogField[];
    columns: CoreCatalogColumn[];
}

export const STATUS_OPTIONS = [
    { value: "ACTIVO", label: "Activo" },
    { value: "INACTIVO", label: "Inactivo" },
];

const keyField = (name: string, placeholder: string): CoreCatalogField => ({
    name,
    label: "Clave",
    kind: "text",
    required: true,
    createOnly: true,
    placeholder,
    hint: "No se puede modificar después: otros módulos la usan para identificarlo.",
});

const statusField = (required: boolean): CoreCatalogField => ({
    name: "status",
    label: "Estado",
    kind: "select",
    source: "status",
    required,
    defaultValue: "ACTIVO",
});

const campusesField = (required: boolean, campusesOf?: string[]): CoreCatalogField => ({
    name: "campus_ids",
    campusesOf,
    label: "Planteles",
    kind: "campuses",
    source: "campuses",
    required,
    wide: true,
    hint: "Los planteles donde se ofrece; puede estar en varios.",
});

const campusesColumn: CoreCatalogColumn = { label: "Planteles", field: "campus_ids", source: "campuses" };

const scheduleField: CoreCatalogField = { name: "schedule", label: "Horario", kind: "text" };

export const CORE_CATALOGS = {
    stages: {
        key: "academic-stages",
        basePath: "/apps/academic/stages",
        title: "Niveles",
        singular: "nivel",
        newLabel: "Nuevo Nivel",
        emptyIcon: "lucide--layers",
        keyField: "academic_stage_key",
        descriptionField: "description",
        fields: [
            keyField("academic_stage_key", "Ej. PR"),
            { name: "description", label: "Descripción", kind: "text", required: true, placeholder: "Ej. PRIMARIA" },
            {
                name: "precedence",
                label: "Orden",
                kind: "number",
                required: true,
                defaultValue: "0",
                hint: "Orden en que se muestran los niveles.",
            },
            statusField(true),
            scheduleField,
            { name: "grade_class", label: "Clase de calificación", kind: "text" },
            { name: "academic_stage_cert", label: "Clave de certificado", kind: "text" },
            { name: "academic_stage_iedu", label: "Clave IEDU", kind: "text" },
            { name: "spei_prefix", label: "Prefijo SPEI", kind: "text" },
            { name: "spei_cost_center", label: "Centro de costo SPEI", kind: "text" },
            campusesField(true),
        ],
        columns: [
            { label: "Clave", field: "academic_stage_key", mono: true },
            { label: "Descripción", field: "description" },
            { label: "Orden", field: "precedence" },
            campusesColumn,
            { label: "Estado", field: "status", source: "status" },
        ],
    },
    programs: {
        key: "academic-programs",
        basePath: "/apps/academic/programs",
        title: "Programas",
        singular: "programa",
        newLabel: "Nuevo Programa",
        emptyIcon: "lucide--book-open",
        keyField: "academic_program_key",
        descriptionField: "description",
        fields: [
            {
                name: "academic_stage_id",
                label: "Nivel",
                kind: "select",
                source: "stages",
                required: true,
                createOnly: true,
                hint: "No se puede cambiar después de crearlo.",
            },
            keyField("academic_program_key", "Ej. PRBASICO"),
            { name: "description", label: "Descripción", kind: "text", required: true, placeholder: "Ej. BÁSICO" },
            statusField(false),
            scheduleField,
            campusesField(true, ["academic_stage_id"]),
        ],
        columns: [
            { label: "Clave", field: "academic_program_key", mono: true },
            { label: "Descripción", field: "description" },
            { label: "Nivel", field: "academic_stage_id", source: "stages" },
            campusesColumn,
            { label: "Estado", field: "status", source: "status" },
        ],
    },
    modalities: {
        key: "academic-modalities",
        basePath: "/apps/academic/modalities",
        title: "Modalidades",
        singular: "modalidad",
        newLabel: "Nueva Modalidad",
        emptyIcon: "lucide--shapes",
        keyField: "academic_modality_key",
        descriptionField: "description",
        fields: [
            {
                name: "academic_stage_id",
                label: "Nivel",
                kind: "select",
                source: "stages",
                virtual: true,
                createOnly: true,
                hint: "Para filtrar los programas.",
            },
            {
                name: "academic_program_id",
                label: "Programa",
                kind: "select",
                source: "programs",
                filterBy: "academic_stage_id",
                required: true,
                createOnly: true,
                hint: "No se puede cambiar después de crearla.",
            },
            keyField("academic_modality_key", "Ej. ESC"),
            {
                name: "description",
                label: "Descripción",
                kind: "text",
                required: true,
                placeholder: "Ej. ESCOLARIZADA",
            },
            statusField(false),
            scheduleField,
            campusesField(true, ["academic_program_id"]),
        ],
        columns: [
            { label: "Clave", field: "academic_modality_key", mono: true },
            { label: "Descripción", field: "description" },
            { label: "Programa", field: "academic_program_id", source: "programs" },
            campusesColumn,
            { label: "Estado", field: "status", source: "status" },
        ],
    },
    programYears: {
        key: "program-years",
        basePath: "/apps/academic/program-years",
        title: "Grados",
        singular: "grado",
        newLabel: "Nuevo Grado",
        emptyIcon: "lucide--graduation-cap",
        keyField: "program_year_key",
        descriptionField: "description",
        fields: [
            {
                name: "academic_stage_id",
                label: "Nivel",
                kind: "select",
                source: "stages",
                required: true,
                hint: "Nivel, programa y modalidad solo cambian mientras ningún grupo o inscripción use el grado.",
            },
            {
                name: "academic_program_id",
                label: "Programa",
                kind: "select",
                source: "programs",
                filterBy: "academic_stage_id",
                placeholder: "Sin programa",
            },
            {
                name: "academic_modality_id",
                label: "Modalidad",
                kind: "select",
                source: "modalities",
                filterBy: "academic_program_id",
                placeholder: "Sin modalidad",
            },
            keyField("program_year_key", "Ej. 1"),
            { name: "description", label: "Descripción", kind: "text", placeholder: "Ej. PRIMERO", wide: true },
            campusesField(true, ["academic_stage_id", "academic_program_id", "academic_modality_id"]),
        ],
        columns: [
            { label: "Clave", field: "program_year_key", mono: true },
            { label: "Descripción", field: "description" },
            { label: "Nivel", field: "academic_stage_id", source: "stages" },
            { label: "Programa", field: "academic_program_id", source: "programs" },
            { label: "Modalidad", field: "academic_modality_id", source: "modalities" },
            campusesColumn,
        ],
    },
} satisfies Record<string, CoreCatalogConfig>;
