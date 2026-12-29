"use client";

// TEMPORARY: index of the migrated academic routes, for manual testing. Delete before merging.
import { useEffect, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { withTenantPrefix } from "@/lib/tenantPath";

interface RouteEntry {
    label: string;
    path: string;
}

interface RouteGroup {
    title: string;
    routes: RouteEntry[];
}

const BASE = "/apps/academic";

const catalog = (title: string, segment: string, sampleId?: string): RouteGroup => ({
    title,
    routes: [
        { label: "Lista", path: `${BASE}/${segment}` },
        { label: "Crear", path: `${BASE}/${segment}/create` },
        ...(sampleId ? [{ label: `Editar (${sampleId})`, path: `${BASE}/${segment}/${sampleId}` }] : []),
    ],
});

const GROUPS: RouteGroup[] = [
    catalog("Academias", "academies", "1ESP"),
    catalog("Categorías", "categories", "1OF"),
    catalog("Departamentos", "departments", "1CEL"),
    catalog("Facultades", "faculties", "ING"),
    catalog("Materias", "subjects", "PROG"),
    {
        title: "Grupos e inscripciones",
        routes: [
            { label: "Grupos", path: `${BASE}/groups` },
            { label: "Materias del grupo (SE1A, 2023)", path: `${BASE}/groups/SE1A?year=2023` },
            { label: "Clonar materias de un ciclo a otro (masivo)", path: `${BASE}/course-clones` },
            { label: "Inscripción por grupo (core: ciclo → alumno → grupo)", path: `${BASE}/group-enrollments` },
            { label: "Inscripción por grupo-materia", path: `${BASE}/enrollments` },
            {
                label: "Inscripción por grupo-materia (SE1A, 2026)",
                path: `${BASE}/enrollments?year=2026&stage=SE&group=SE1A`,
            },
            { label: "Inscripción por alumno", path: `${BASE}/student-enrollments` },
            { label: "Inscripción Bloque Alumno (materia → bloque)", path: `${BASE}/student-blocks` },
            { label: "Inscripción Bloque Masiva (ciclo → nivel → filtros)", path: `${BASE}/block-enrollments` },
            { label: "Calificaciones del alumno (ciclo → alumno)", path: `${BASE}/student-grades` },
        ],
    },
    catalog("Planteles (core)", "campuses"),
    catalog("Niveles (core)", "stages", "198"),
    catalog("Programas (core)", "programs", "744"),
    catalog("Modalidades (core)", "modalities"),
    catalog("Grados (core)", "program-years", "1777"),
    {
        title: "Calificaciones",
        routes: [
            { label: "Captura de calificaciones (administrador)", path: `${BASE}/grades` },
            { label: "Mis calificaciones (profesor de la sesión)", path: `${BASE}/my-grades` },
            { label: "Periodos de calificación", path: `${BASE}/terms` },
            { label: "Periodos (2023, SE)", path: `${BASE}/terms?year=2023&stage=SE` },
            { label: "Crear periodo", path: `${BASE}/terms/create` },
            { label: "Editar periodo (2023 / SE / 1)", path: `${BASE}/terms/1?year=2023&stage=SE` },
            { label: "Fórmulas de periodos (catálogo)", path: `${BASE}/formulas` },
            { label: "Nueva fórmula", path: `${BASE}/formulas/create` },
            { label: "Configuración de calificaciones", path: `${BASE}/grade-configs` },
            { label: "Cierre de ciclo (historial académico)", path: `${BASE}/record-closings` },
            { label: "Consolidar historial académico", path: `${BASE}/history-consolidation` },
            { label: "Historial académico del alumno", path: `${BASE}/history` },
            { label: "Actas de calificaciones (reportes)", path: `${BASE}/reports/actas` },
            { label: "Concentrados de calificaciones (reportes)", path: `${BASE}/reports/concentrados` },
            { label: "Boletas de calificaciones (reportes)", path: `${BASE}/reports/boletas` },
            { label: "Listas por grupo (reportes)", path: `${BASE}/reports/group-enrollment` },
            { label: "Listas por materia (reportes)", path: `${BASE}/reports/subject-enrollment` },
            { label: "Configuración (PR)", path: `${BASE}/grade-configs?stage=PR` },
            { label: "Nueva configuración", path: `${BASE}/grade-configs/create` },
        ],
    },
    {
        title: "Formatos de impresión (reportes)",
        routes: [
            { label: "Lista", path: `${BASE}/reports/formats` },
            { label: "Nuevo formato", path: `${BASE}/reports/formats/create` },
            { label: "Ver global (ACTA_GENERICA)", path: `${BASE}/reports/formats/ACTA_GENERICA` },
            { label: "Ver global (CONCENTRADO_GENERAL)", path: `${BASE}/reports/formats/CONCENTRADO_GENERAL` },
            {
                label: "Personalizar para la escuela (CONCENTRADO_GENERAL)",
                path: `${BASE}/reports/formats/create?from=CONCENTRADO_GENERAL&customize=1`,
            },
            {
                label: "Nuevo a partir de otro (ACTA_GENERICA)",
                path: `${BASE}/reports/formats/create?from=ACTA_GENERICA`,
            },
        ],
    },
    {
        title: "Accesos (roles y permisos)",
        routes: [
            { label: "Roles y sus permisos", path: "/apps/access/roles" },
            {
                label: "Catálogo de usuarios (datos, contraseña, roles, planteles y niveles)",
                path: "/apps/people/users",
            },
            { label: "Catálogo: módulos, grupos de menú y permisos", path: "/apps/access/permissions" },
            { label: "Menú de alumnos y familiares (general o por nivel)", path: "/apps/access/student-menu" },
            { label: "Excepciones por persona", path: "/apps/access/restrictions" },
            { label: "Configuración del portal (modo de menú, exigir permisos)", path: "/apps/access/settings" },
            { label: "Mi menú con el nuevo modelo (probar en el menú)", path: "/apps/access/me" },
        ],
    },
    {
        title: "Planes de estudio",
        routes: [
            { label: "Lista", path: `${BASE}/curriculums` },
            { label: "Crear", path: `${BASE}/curriculums/create` },
            { label: "Detalle (7)", path: `${BASE}/curriculums/7` },
            { label: "Editar (7)", path: `${BASE}/curriculums/7/edit` },
            { label: "Agregar materia al plan (7)", path: `${BASE}/curriculums/7/subjects/create` },
            { label: "Editar materia del plan (7 / B3EFP-1)", path: `${BASE}/curriculums/7/subjects/B3EFP-1` },
        ],
    },
];

export default function AcademicRoutesPage() {
    // Shown URLs use the browser's origin, so this works on any host/port.
    const [origin, setOrigin] = useState("");
    useEffect(() => setOrigin(window.location.origin), []);

    return (
        <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
                <h1 className="text-xl font-semibold">Rutas del módulo académico</h1>
                <p className="text-base-content/70 text-sm">
                    Página temporal de pruebas. Los IDs de las rutas de edición son ejemplos de la escuela 1000.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
                    {GROUPS.map((group) => (
                        <div key={group.title}>
                            <h2 className="mb-2 font-medium">{group.title}</h2>
                            <ul className="space-y-1">
                                {group.routes.map((route) => (
                                    <li key={route.path}>
                                        <Link href={route.path} className="link link-primary">
                                            {route.label}
                                        </Link>
                                        <div className="text-base-content/60 font-mono text-xs break-all">
                                            {origin}
                                            {withTenantPrefix(route.path)}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
