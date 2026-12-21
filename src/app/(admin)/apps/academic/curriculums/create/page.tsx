import type { Metadata } from "next";

import { PageTitle } from "@/components/PageTitle";

import CurriculumFormPage from "../CurriculumFormPage";

export const metadata: Metadata = {
    title: "Crear Plan de estudios - Interschool",
};

export default function CreateCurriculumPage() {
    return (
        <>
            <PageTitle title="Crear Plan de estudios" />
            <div className="mt-6">
                <CurriculumFormPage />
            </div>
        </>
    );
}
