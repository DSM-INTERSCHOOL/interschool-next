"use client";

import { use } from "react";

import BlockLinksPage from "../BlockLinksPage";

interface BlockPageProps {
    params: Promise<{ courseId: string }>;
}

export default function BlockPage({ params }: BlockPageProps) {
    const { courseId } = use(params);
    return <BlockLinksPage courseId={decodeURIComponent(courseId)} />;
}
