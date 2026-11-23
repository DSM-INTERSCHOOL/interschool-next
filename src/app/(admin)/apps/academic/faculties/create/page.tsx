import type { Metadata } from "next";

import { PageTitle } from "@/components/PageTitle";

import CatalogFormPage from "../../catalogs/CatalogFormPage";
import { CATALOGS } from "../../catalogs/config";

export const metadata: Metadata = {
    title: "Crear Facultad - Interschool",
};

export default function CreatePage() {
    return (
        <>
            <PageTitle title="Crear Facultad" />
            <div className="mt-6">
                <CatalogFormPage config={CATALOGS.faculties} />
            </div>
        </>
    );
}
