"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import CurriculumSubjectFormPage from "../../../CurriculumSubjectFormPage";

interface EditCurriculumSubjectPageProps {
    params: Promise<{ id: string; subjectId: string }>;
}

export default function EditCurriculumSubjectPage({ params }: EditCurriculumSubjectPageProps) {
    const { id, subjectId } = use(params);

    return (
        <>
            <PageTitle title="Editar Materia del plan" />
            <div className="mt-6">
                <CurriculumSubjectFormPage
                    curriculumId={decodeURIComponent(id)}
                    subjectId={decodeURIComponent(subjectId)}
                />
            </div>
        </>
    );
}
