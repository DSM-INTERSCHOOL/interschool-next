import type { Metadata } from "next";

import { PageTitle } from "@/components/PageTitle";

import CoreCatalogFormPage from "../../core-catalogs/CoreCatalogFormPage";
import { CORE_CATALOGS } from "../../core-catalogs/config";

export const metadata: Metadata = {
    title: "Crear Modalidad - Interschool",
};

export default function CreatePage() {
    return (
        <>
            <PageTitle title="Crear Modalidad" />
            <div className="mt-6">
                <CoreCatalogFormPage config={CORE_CATALOGS.modalities} />
            </div>
        </>
    );
}
