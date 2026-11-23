"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import SubjectFormPage from "../SubjectFormPage";

interface EditSubjectPageProps {
    params: Promise<{ id: string }>;
}

export default function EditSubjectPage({ params }: EditSubjectPageProps) {
    const { id } = use(params);

    return (
        <>
            <PageTitle title="Editar Materia" />
            <div className="mt-6">
                <SubjectFormPage subjectId={decodeURIComponent(id)} />
            </div>
        </>
    );
}
