"use client";

import { use } from "react";

import TermsListPage from "./TermsListPage";

interface TermsPageProps {
    searchParams: Promise<{ year?: string; stage?: string }>;
}

export default function TermsPage({ searchParams }: TermsPageProps) {
    const { year, stage } = use(searchParams);
    return <TermsListPage initialYear={year} initialStage={stage} />;
}
