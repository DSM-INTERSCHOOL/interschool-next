"use client";

import { Suspense } from "react";

import HistoryPage from "./HistoryPage";

// useSearchParams (?person=) needs a Suspense boundary
export default function Page() {
    return (
        <Suspense>
            <HistoryPage />
        </Suspense>
    );
}
