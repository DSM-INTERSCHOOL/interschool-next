import type { Metadata } from "next";

import { PageTitle } from "@/components/PageTitle";

import CoreCatalogFormPage from "../../core-catalogs/CoreCatalogFormPage";
import { CORE_CATALOGS } from "../../core-catalogs/config";

export const metadata: Metadata = {
    title: "Crear Plantel - Interschool",
};

export default function CreatePage() {
    return (
        <>
            <PageTitle title="Crear Plantel" />
            <div className="mt-6">
                <CoreCatalogFormPage config={CORE_CATALOGS.campuses} />
            </div>
        </>
    );
}
