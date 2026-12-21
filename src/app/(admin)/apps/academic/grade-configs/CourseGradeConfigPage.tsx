"use client";

import { useCallback, useEffect, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { CourseRead } from "@/interfaces/ICourse";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { getCourse } from "@/services/course.service";
import { getCourseGradeConfigs } from "@/services/gradeConfig.service";

import { ErrorAlert } from "../components/FormFields";
import { curriculumEditPath, curriculumPath } from "../curriculums/constants";
import { groupCoursesPath } from "../groups/constants";
import { useAcademicOptions } from "../hooks/useAcademicOptions";
import { InheritedFrom, ScopedGradeConfig } from "./components/ScopedGradeConfig";
import { GRADE_CONFIGS_PATH } from "./constants";

// The grade config of a root course: a subject of a group in a year. Its
// sub-courses take it too.
export default function CourseGradeConfigPage({ courseId }: { courseId: string }) {
    const { stageLabel, programLabel } = useAcademicOptions();
    const [course, setCourse] = useState<CourseRead | null>(null);
    const [curriculumId, setCurriculumId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        getCourse({ schoolId: getOrgConfig().schoolId, courseId })
            .then((data) => !cancelled && setCourse(data))
            .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Error al cargar el curso")))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [courseId]);

    const load = useCallback(async () => {
        const data = await getCourseGradeConfigs({ schoolId: getOrgConfig().schoolId, courseId });
        setCurriculumId(data.curriculum_id);
        return { own: data.own, inherited: data.inherited, inheritedFrom: data.inherited_from };
    }, [courseId]);

    const inheritedLink = (from: InheritedFrom) =>
        from === "CURRICULUM" && curriculumId ? (
            <Link href={curriculumEditPath(curriculumId)} className="link link-primary text-xs">
                Ver plan
            </Link>
        ) : from === "GENERAL" ? (
            <Link href={GRADE_CONFIGS_PATH} className="link link-primary text-xs">
                Ver configuraciones generales
            </Link>
        ) : null;

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <LoadingSpinner message="Cargando curso..." />
            </div>
        );
    }

    return (
        <>
            <PageTitle title={course ? `Calificaciones de ${course.name}` : "Configuración del curso"} />
            <div className="mt-6 space-y-6">
                <ErrorAlert message={error} />
                {course && (
                    <>
                        <div className="card bg-base-100 shadow-lg">
                            <div className="card-body">
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div className="grid grow grid-cols-2 gap-x-8 gap-y-3 text-sm md:grid-cols-5">
                                        <div>
                                            <div className="text-base-content/60 text-xs">Materia</div>
                                            <div>
                                                {course.name}{" "}
                                                <span className="font-mono text-xs">({course.subject_id})</span>
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-base-content/60 text-xs">Grupo</div>
                                            <div>{course.group_id}</div>
                                        </div>
                                        <div>
                                            <div className="text-base-content/60 text-xs">Ciclo</div>
                                            <div>{course.academic_year_id}</div>
                                        </div>
                                        <div>
                                            <div className="text-base-content/60 text-xs">Nivel · programa</div>
                                            <div>
                                                {stageLabel(course.academic_stage_id)}
                                                {course.academic_program_id &&
                                                    ` · ${programLabel(course.academic_program_id)}`}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-base-content/60 text-xs">Plan de estudios</div>
                                            <div>
                                                {curriculumId ? (
                                                    <Link href={curriculumPath(curriculumId)} className="link">
                                                        {curriculumId}
                                                    </Link>
                                                ) : (
                                                    "—"
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <Link
                                        href={groupCoursesPath(course.group_id, course.academic_year_id)}
                                        className="btn btn-ghost btn-sm">
                                        <span className="iconify lucide--arrow-left size-4"></span>
                                        Volver al grupo
                                    </Link>
                                </div>
                            </div>
                        </div>
                        {course.is_root ? (
                            <ScopedGradeConfig
                                scope={{ course: courseId }}
                                noun="curso"
                                load={load}
                                description="Cómo se capturan, calculan y muestran las calificaciones de esta materia en este grupo y ciclo (y de sus sub-cursos)."
                                inheritedLink={inheritedLink}
                            />
                        ) : (
                            <div className="alert alert-info">
                                Un sub-curso usa la configuración de su curso raíz (la materia del grupo).
                            </div>
                        )}
                    </>
                )}
            </div>
        </>
    );
}
