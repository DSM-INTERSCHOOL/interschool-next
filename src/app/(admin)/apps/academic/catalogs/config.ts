import { AcademicCatalogKey } from "@/services/academicCatalog.service";

export interface CatalogConfig {
    key: AcademicCatalogKey;
    basePath: string;
    title: string; // "Academias"
    singular: string; // "academia"
    newLabel: string; // "Nueva Academia"
    idPlaceholder: string;
    namePlaceholder: string;
    emptyIcon: string;
    // the whole catalog in one table, its order changed with arrows (the
    // order the concentrados group the subjects in)
    orderable?: boolean;
}

export const CATALOGS: Record<AcademicCatalogKey, CatalogConfig> = {
    academies: {
        key: "academies",
        basePath: "/apps/academic/academies",
        title: "Academias",
        singular: "academia",
        newLabel: "Nueva Academia",
        idPlaceholder: "Ej. AMAT",
        namePlaceholder: "Ej. Academia de Matemáticas",
        emptyIcon: "lucide--school",
        orderable: true,
    },
    categories: {
        key: "categories",
        basePath: "/apps/academic/categories",
        title: "Categorías",
        singular: "categoría",
        newLabel: "Nueva Categoría",
        idPlaceholder: "Ej. 1OF",
        namePlaceholder: "Ej. OFICIALES",
        emptyIcon: "lucide--tags",
        orderable: true,
    },
    departments: {
        key: "departments",
        basePath: "/apps/academic/departments",
        title: "Departamentos",
        singular: "departamento",
        newLabel: "Nuevo Departamento",
        idPlaceholder: "Ej. BAS",
        namePlaceholder: "Ej. Ciencias Básicas",
        emptyIcon: "lucide--building-2",
    },
    faculties: {
        key: "faculties",
        basePath: "/apps/academic/faculties",
        title: "Facultades",
        singular: "facultad",
        newLabel: "Nueva Facultad",
        idPlaceholder: "Ej. ING",
        namePlaceholder: "Ej. Ingeniería",
        emptyIcon: "lucide--landmark",
    },
};
