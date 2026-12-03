"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import FormulaFormPage from "../FormulaFormPage";

interface EditFormulaPageProps {
    params: Promise<{ formulaId: string }>;
}

export default function EditFormulaPage({ params }: EditFormulaPageProps) {
    const { formulaId } = use(params);

    return (
        <>
            <PageTitle title="Editar fórmula" />
            <div className="mt-6">
                <FormulaFormPage formulaId={decodeURIComponent(formulaId)} />
            </div>
        </>
    );
}
