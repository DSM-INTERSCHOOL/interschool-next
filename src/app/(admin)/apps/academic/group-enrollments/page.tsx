"use client";

import { use } from "react";

import GroupEnrollmentsPage from "./GroupEnrollmentsPage";

interface PageProps {
    searchParams: Promise<{ year?: string }>;
}

export default function Page({ searchParams }: PageProps) {
    const { year } = use(searchParams);

    return <GroupEnrollmentsPage initial={{ year }} />;
}
