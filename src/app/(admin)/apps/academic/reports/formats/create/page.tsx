"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import ReportFormatFormPage from "../ReportFormatFormPage";

interface CreateReportFormatPageProps {
    // from: a format to start from; customize=1: the school's version of a
    // global format (with its code)
    searchParams: Promise<{ from?: string; customize?: string }>;
}

export default function CreateReportFormatPage({ searchParams }: CreateReportFormatPageProps) {
    const { from, customize } = use(searchParams);
    const customizing = !!from && customize === "1";
    return (
        <>
            <PageTitle title={customizing ? "Personalizar formato de impresión" : "Nuevo formato de impresión"} />
            <div className="mt-6">
                <ReportFormatFormPage fromCode={from} customize={customizing} />
            </div>
        </>
    );
}
