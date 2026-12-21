"use client";

import { use } from "react";

import EnrollmentsPage from "./EnrollmentsPage";

interface PageProps {
    searchParams: Promise<{ year?: string; stage?: string; group?: string }>;
}

export default function Page({ searchParams }: PageProps) {
    const { year, stage, group } = use(searchParams);

    return <EnrollmentsPage initial={{ year, stage, group }} />;
}
