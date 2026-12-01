"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import GradeConfigFormPage from "../GradeConfigFormPage";

interface CreateGradeConfigPageProps {
    // from: a config to start a new version of.
    searchParams: Promise<{ stage?: string; from?: string }>;
}

export default function CreateGradeConfigPage({ searchParams }: CreateGradeConfigPageProps) {
    const { stage, from } = use(searchParams);

    return (
        <>
            <PageTitle title={from ? "Nueva versión de la configuración" : "Nueva configuración de calificaciones"} />
            <div className="mt-6">
                <GradeConfigFormPage initialStage={stage} fromId={from} />
            </div>
        </>
    );
}
