import type { Metadata } from "next";

import { PageTitle } from "@/components/PageTitle";

import CoreCatalogFormPage from "../../core-catalogs/CoreCatalogFormPage";
import { CORE_CATALOGS } from "../../core-catalogs/config";

export const metadata: Metadata = {
    title: "Crear Programa - Interschool",
};

export default function CreatePage() {
    return (
        <>
            <PageTitle title="Crear Programa" />
            <div className="mt-6">
                <CoreCatalogFormPage config={CORE_CATALOGS.programs} />
            </div>
        </>
    );
}
