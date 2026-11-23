import type { Metadata } from "next";

import { PageTitle } from "@/components/PageTitle";

import CatalogFormPage from "../../catalogs/CatalogFormPage";
import { CATALOGS } from "../../catalogs/config";

export const metadata: Metadata = {
    title: "Crear Academia - Interschool",
};

export default function CreatePage() {
    return (
        <>
            <PageTitle title="Crear Academia" />
            <div className="mt-6">
                <CatalogFormPage config={CATALOGS.academies} />
            </div>
        </>
    );
}
