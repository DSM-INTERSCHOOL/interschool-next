"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import CurriculumSubjectFormPage from "../../../CurriculumSubjectFormPage";

interface CreateCurriculumSubjectPageProps {
    params: Promise<{ id: string }>;
}

export default function CreateCurriculumSubjectPage({ params }: CreateCurriculumSubjectPageProps) {
    const { id } = use(params);

    return (
        <>
            <PageTitle title="Agregar Materia al plan" />
            <div className="mt-6">
                <CurriculumSubjectFormPage curriculumId={decodeURIComponent(id)} />
            </div>
        </>
    );
}
