"use client";

import { use } from "react";

import CurriculumDetailPage from "../CurriculumDetailPage";

interface CurriculumPageProps {
    params: Promise<{ id: string }>;
}

export default function CurriculumPage({ params }: CurriculumPageProps) {
    const { id } = use(params);

    return <CurriculumDetailPage curriculumId={decodeURIComponent(id)} />;
}
