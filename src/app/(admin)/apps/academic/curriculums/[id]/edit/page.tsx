"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import CurriculumFormPage from "../../CurriculumFormPage";

interface EditCurriculumPageProps {
    params: Promise<{ id: string }>;
}

export default function EditCurriculumPage({ params }: EditCurriculumPageProps) {
    const { id } = use(params);

    return (
        <>
            <PageTitle title="Editar Plan de estudios" />
            <div className="mt-6">
                <CurriculumFormPage curriculumId={decodeURIComponent(id)} />
            </div>
        </>
    );
}
