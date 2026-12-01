"use client";

import { use } from "react";

import GradeConfigsListPage from "./GradeConfigsListPage";

interface GradeConfigsPageProps {
    searchParams: Promise<{ stage?: string }>;
}

export default function GradeConfigsPage({ searchParams }: GradeConfigsPageProps) {
    const { stage } = use(searchParams);
    return <GradeConfigsListPage initialStage={stage} />;
}
