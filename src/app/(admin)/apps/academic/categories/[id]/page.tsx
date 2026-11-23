"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import CatalogFormPage from "../../catalogs/CatalogFormPage";
import { CATALOGS } from "../../catalogs/config";

interface EditPageProps {
    params: Promise<{ id: string }>;
}

export default function EditPage({ params }: EditPageProps) {
    const { id } = use(params);

    return (
        <>
            <PageTitle title="Editar Categoría" />
            <div className="mt-6">
                <CatalogFormPage config={CATALOGS.categories} itemId={decodeURIComponent(id)} />
            </div>
        </>
    );
}
