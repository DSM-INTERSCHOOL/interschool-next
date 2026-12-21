"use client";

import { use } from "react";

import GroupCoursesPage from "../GroupCoursesPage";

interface GroupPageProps {
    params: Promise<{ groupKey: string }>;
    searchParams: Promise<{ year?: string }>;
}

export default function GroupPage({ params, searchParams }: GroupPageProps) {
    const { groupKey } = use(params);
    const { year } = use(searchParams);

    return <GroupCoursesPage groupKey={decodeURIComponent(groupKey)} initialYear={year} />;
}
