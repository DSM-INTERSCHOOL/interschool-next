"use client";

import { PageTitle } from "@/components/PageTitle";

import FormulaFormPage from "../FormulaFormPage";

export default function CreateFormulaPage() {
    return (
        <>
            <PageTitle title="Nueva fórmula" />
            <div className="mt-6">
                <FormulaFormPage />
            </div>
        </>
    );
}
