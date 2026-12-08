"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import ReportFormatFormPage from "../ReportFormatFormPage";

interface EditReportFormatPageProps {
    params: Promise<{ code: string }>;
}

export default function EditReportFormatPage({ params }: EditReportFormatPageProps) {
    const { code } = use(params);
    return (
        <>
            <PageTitle title="Formato de impresión" />
            <div className="mt-6">
                <ReportFormatFormPage code={decodeURIComponent(code)} />
            </div>
        </>
    );
}
