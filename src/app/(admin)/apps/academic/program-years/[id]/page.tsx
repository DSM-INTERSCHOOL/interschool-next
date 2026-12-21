"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import CoreCatalogFormPage from "../../core-catalogs/CoreCatalogFormPage";
import { CORE_CATALOGS } from "../../core-catalogs/config";

interface EditPageProps {
    params: Promise<{ id: string }>;
}

export default function EditPage({ params }: EditPageProps) {
    const { id } = use(params);

    return (
        <>
            <PageTitle title="Editar Grado" />
            <div className="mt-6">
                <CoreCatalogFormPage config={CORE_CATALOGS.programYears} itemId={decodeURIComponent(id)} />
            </div>
        </>
    );
}
