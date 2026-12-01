"use client";

import { use } from "react";

import { PageTitle } from "@/components/PageTitle";

import GradeConfigFormPage from "../GradeConfigFormPage";

interface CreateGradeConfigPageProps {
    // from: a config to start a new version of (or to copy for a
    // curriculum or course). curriculum / course: a curriculum's / root
    // course's config.
    searchParams: Promise<{ stage?: string; from?: string; curriculum?: string; course?: string }>;
}

export default function CreateGradeConfigPage({ searchParams }: CreateGradeConfigPageProps) {
    const { stage, from, curriculum, course } = use(searchParams);
    const title = course
        ? "Configuración de calificaciones del curso"
        : curriculum
          ? "Configuración de calificaciones del plan"
          : from
            ? "Nueva versión de la configuración"
            : "Nueva configuración de calificaciones";

    return (
        <>
            <PageTitle title={title} />
            <div className="mt-6">
                <GradeConfigFormPage initialStage={stage} fromId={from} curriculumId={curriculum} courseId={course} />
            </div>
        </>
    );
}
