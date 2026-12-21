// Simple academic catalogs served by the course-graph API:
// academies, categories, departments and faculties. They all share the same
// shape (id, name, index) and differ only in the field prefix.

export interface CoursePage<T> {
    data: T[];
    total_pages: number;
}

interface AuditFields {
    school_id?: string;
    created?: string | null;
    modified?: string | null;
    created_by?: string | null;
    modified_by?: string | null;
}

export interface AcademyRead extends AuditFields {
    academy_id: string;
    academy_name: string;
    index?: number | string | null;
}

export interface AcademicCategoryRead extends AuditFields {
    category_id: string;
    category_name: string;
    index?: number | string | null;
}

export interface DepartmentRead extends AuditFields {
    department_id: string;
    department_internal_id?: string | null;
    department_name: string;
    index?: number | string | null;
}

export interface FacultyRead extends AuditFields {
    faculty_id: string;
    faculty_internal_id?: string | null;
    faculty_name: string;
    index?: number | string | null;
}

// Normalized row used by the shared catalog screens.
export interface CatalogItem {
    id: string;
    name: string;
    index: string;
    created?: string | null;
    modified?: string | null;
}

export interface CatalogFormData {
    id: string;
    name: string;
    index: string;
}
