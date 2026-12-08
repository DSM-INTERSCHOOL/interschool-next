"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import TermFormPage from "../TermFormPage";

interface CreateTermPageProps {
    searchParams: Promise<{ year?: string; stage?: string; campus?: string }>;
}

export default function CreateTermPage({ searchParams }: CreateTermPageProps) {
    const { year, stage, campus } = use(searchParams);

    return (
        <>
            <PageTitle title="Crear periodo de calificación" />
            <div className="mt-6">
                <TermFormPage initialYear={year} initialStage={stage} initialCampus={campus} />
            </div>
        </>
    );
}
