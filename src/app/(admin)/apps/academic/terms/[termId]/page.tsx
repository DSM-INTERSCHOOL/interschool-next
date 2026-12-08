"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import TermFormPage from "../TermFormPage";

interface EditTermPageProps {
    params: Promise<{ termId: string }>;
    searchParams: Promise<{ year?: string; stage?: string; campus?: string }>;
}

// A term is identified by its year and stage too, passed as ?year=&stage=
// (and its campus, ?campus=, if it's a campus's own).
export default function EditTermPage({ params, searchParams }: EditTermPageProps) {
    const { termId } = use(params);
    const { year, stage, campus } = use(searchParams);

    return (
        <>
            <PageTitle title="Editar periodo de calificación" />
            <div className="mt-6">
                {year && stage ? (
                    <TermFormPage
                        termKey={{
                            academicYearId: year,
                            academicStageId: stage,
                            termId: decodeURIComponent(termId),
                            campusId: campus || null,
                        }}
                    />
                ) : (
                    <div className="alert alert-error">
                        <span className="iconify lucide--alert-circle size-6"></span>
                        <div>Falta el ciclo o el nivel del periodo en la dirección.</div>
                    </div>
                )}
            </div>
        </>
    );
}
