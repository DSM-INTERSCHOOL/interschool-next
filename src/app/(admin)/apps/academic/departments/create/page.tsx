import type { Metadata } from "next";

import { PageTitle } from "@/components/PageTitle";

import CatalogFormPage from "../../catalogs/CatalogFormPage";
import { CATALOGS } from "../../catalogs/config";

export const metadata: Metadata = {
    title: "Crear Departamento - Interschool",
};

export default function CreatePage() {
    return (
        <>
            <PageTitle title="Crear Departamento" />
            <div className="mt-6">
                <CatalogFormPage config={CATALOGS.departments} />
            </div>
        </>
    );
}
