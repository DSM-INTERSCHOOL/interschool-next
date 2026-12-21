import type { Metadata } from "next";

import { PageTitle } from "@/components/PageTitle";

import SubjectFormPage from "../SubjectFormPage";

export const metadata: Metadata = {
    title: "Crear Materia - Interschool",
};

export default function CreateSubjectPage() {
    return (
        <>
            <PageTitle title="Crear Materia" />
            <div className="mt-6">
                <SubjectFormPage />
            </div>
        </>
    );
}
