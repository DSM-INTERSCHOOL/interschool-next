"use client";

import { use } from "react";

import CourseGradeConfigPage from "../../CourseGradeConfigPage";

interface CourseGradeConfigRouteProps {
    params: Promise<{ courseId: string }>;
}

export default function CourseGradeConfigRoute({ params }: CourseGradeConfigRouteProps) {
    const { courseId } = use(params);

    return <CourseGradeConfigPage courseId={decodeURIComponent(courseId)} />;
}
