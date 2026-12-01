"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import GradeConfigFormPage from "../GradeConfigFormPage";

interface EditGradeConfigPageProps {
    params: Promise<{ configId: string }>;
}

export default function EditGradeConfigPage({ params }: EditGradeConfigPageProps) {
    const { configId } = use(params);

    return (
        <>
            <PageTitle title="Editar configuración de calificaciones" />
            <div className="mt-6">
                <GradeConfigFormPage gradeConfigId={decodeURIComponent(configId)} />
            </div>
        </>
    );
}
