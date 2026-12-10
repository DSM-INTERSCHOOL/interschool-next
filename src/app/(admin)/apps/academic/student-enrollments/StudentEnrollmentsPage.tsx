"use client";

import { useEffect, useState } from "react";

import { AppLink as Link } from "@/components/AppLink";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PageTitle } from "@/components/PageTitle";
import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getOrgConfig } from "@/lib/orgConfig";
import { countCourseGrades } from "@/services/enrollment.service";

import { CourseDropModal } from "../components/CourseDropModal";
import { ErrorAlert, SelectField } from "../components/FormFields";
import { groupCoursesPath } from "../groups/constants";
import { useAcademicYearOptions } from "../hooks/useCoreGroups";
import { studentFullName } from "../lib/enrollmentSync";
import { EnrollCoursesModal } from "./components/EnrollCoursesModal";
import { GroupEnrollmentDetails } from "./components/GroupEnrollmentDetails";
import { StudentSearchField } from "./components/StudentSearchField";
import { EnrolledCourse, useStudentEnrollments } from "./hooks/useStudentEnrollments";

// Enrollment by student: search a student (core), see the courses they're
// enrolled in for an academic year (course-graph) and enroll them in one or
// more courses of any group, or unenroll them.
export default function StudentEnrollmentsPage() {
    const { years, defaultYear, error: yearsError } = useAcademicYearOptions();
    const [yearValue, setYearValue] = useState("");
    const [student, setStudent] = useState<CoreStudentResult | null>(null);
    const [pickerOpen, setPickerOpen] = useState(false);
    // the course to unenroll, with the student's grades in it (deleted too)
    const [unenrollTarget, setUnenrollTarget] = useState<{ course: EnrolledCourse; grades: number } | null>(null);
    const [checking, setChecking] = useState(false);
    const [checkError, setCheckError] = useState<string | null>(null);

    // Default to the most recent academic year.
    useEffect(() => {
        if (!yearValue && defaultYear) setYearValue(defaultYear);
    }, [yearValue, defaultYear]);

    const year = years.find((option) => option.value === yearValue) ?? null;
    const {
        groupEnrollment,
        groupEnrollments,
        courses,
        enrolledCourseIds,
        loading,
        error,
        busy,
        actionError,
        message,
        enroll,
        unenroll,
    } = useStudentEnrollments(year, student);

    const studentName = student ? studentFullName(student) : "";

    const askUnenroll = async (course: EnrolledCourse) => {
        if (!student) return;
        setChecking(true);
        setCheckError(null);
        try {
            const counts = await countCourseGrades({
                schoolId: getOrgConfig().schoolId,
                personIds: [student.person_internal_id],
                courseIds: [course.root.course_id],
            });
            setUnenrollTarget({ course, grades: counts.reduce((total, row) => total + row.grades, 0) });
        } catch (err) {
            setCheckError(getApiErrorMessage(err, "No se pudieron leer sus calificaciones"));
        } finally {
            setChecking(false);
        }
    };
    const ready = !!student && !!year;

    return (
        <>
            <PageTitle title="Inscripción por alumno" />
            <div className="mt-6 space-y-6">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <SelectField
                                label="Ciclo escolar"
                                value={yearValue}
                                options={years}
                                onChange={setYearValue}
                                placeholder="Selecciona un ciclo"
                                disabled={!!busy}
                            />
                            <StudentSearchField student={student} onSelect={setStudent} className="md:col-span-2" />
                        </div>
                        <ErrorAlert message={yearsError} />
                        {ready && !loading && !error && (
                            <div className="mt-4">
                                <h2 className="mb-3 font-semibold">Inscripción en el ciclo {yearValue}</h2>
                                {groupEnrollments.length === 0 ? (
                                    <div className="alert alert-warning">
                                        <span className="iconify lucide--alert-triangle size-5"></span>
                                        <div>
                                            El alumno no tiene inscripción a grupo en este ciclo en el sistema central;
                                            las inscripciones a cursos solo se registran en el sistema académico.
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {groupEnrollments.length > 1 && (
                                            <p className="text-warning text-sm">
                                                El alumno tiene {groupEnrollments.length} inscripciones a grupo en el
                                                ciclo; se usa la primera para registrar en el sistema central.
                                            </p>
                                        )}
                                        {groupEnrollments.map((row, i) => (
                                            <div
                                                key={row.enrollment_id ?? i}
                                                className={i > 0 ? "border-base-300 border-t pt-4" : ""}>
                                                <GroupEnrollmentDetails enrollment={row} yearValue={yearValue} />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {ready && (
                    <div className="card bg-base-100 shadow-lg">
                        <div className="card-body">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-lg font-semibold">
                                    Cursos inscritos
                                    {!loading && <span className="text-base-content/60 ml-2">({courses.length})</span>}
                                </h2>
                                <button
                                    className="btn btn-primary"
                                    onClick={() => setPickerOpen(true)}
                                    disabled={loading || !!busy}>
                                    <span className="iconify lucide--plus size-5"></span>
                                    Inscribir en cursos
                                </button>
                            </div>

                            <ErrorAlert message={error} />
                            <ErrorAlert message={actionError} />
                            <ErrorAlert message={checkError} />
                            {busy && (
                                <div className="alert alert-info mb-4">
                                    <span className="loading loading-spinner loading-sm"></span>
                                    <div>{busy}</div>
                                </div>
                            )}
                            {message && !busy && (
                                <div className="alert alert-success mb-4">
                                    <span className="iconify lucide--check-circle size-6"></span>
                                    <div>{message}</div>
                                </div>
                            )}

                            {loading ? (
                                <div className="flex justify-center py-12">
                                    <LoadingSpinner message="Cargando inscripciones..." />
                                </div>
                            ) : courses.length === 0 ? (
                                <p className="text-base-content/60 py-12 text-center">
                                    El alumno no está inscrito en ningún curso del ciclo {yearValue}.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="table-zebra table w-full">
                                        <thead>
                                            <tr>
                                                <th>Materia</th>
                                                <th>Grupo</th>
                                                <th>Submaterias</th>
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {courses.map((course) => (
                                                <tr key={course.root.course_id}>
                                                    <td>
                                                        <div className="font-medium">{course.root.name}</div>
                                                        <div className="text-base-content/60 font-mono text-xs">
                                                            {course.root.subject_id}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <Link
                                                            href={groupCoursesPath(course.root.group_id, yearValue)}
                                                            className="link link-hover">
                                                            {course.root.group_id}
                                                        </Link>
                                                    </td>
                                                    <td className="whitespace-nowrap">
                                                        {course.subCourseCount === 0 ? (
                                                            "—"
                                                        ) : (
                                                            <span
                                                                className={
                                                                    course.enrolledSubCourses < course.subCourseCount
                                                                        ? "text-warning"
                                                                        : ""
                                                                }>
                                                                {course.enrolledSubCourses} de {course.subCourseCount}
                                                            </span>
                                                        )}
                                                        {!course.rootEnrollment && (
                                                            <span className="badge badge-warning badge-sm ml-2">
                                                                sin la materia
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <div className="flex justify-end">
                                                            <button
                                                                className="btn btn-ghost btn-xs text-error"
                                                                title="Dar de baja"
                                                                onClick={() => askUnenroll(course)}
                                                                disabled={!!busy || checking}>
                                                                <span className="iconify lucide--user-minus size-4"></span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {pickerOpen && student && (
                <EnrollCoursesModal
                    academicYearId={yearValue}
                    studentName={studentName}
                    placement={groupEnrollment}
                    enrolledCourseIds={enrolledCourseIds}
                    onClose={() => setPickerOpen(false)}
                    onEnroll={async (selected) => {
                        setPickerOpen(false);
                        await enroll(selected);
                    }}
                />
            )}

            <CourseDropModal
                isOpen={!!unenrollTarget}
                title="Dar de baja"
                confirmLabel="Dar de baja"
                intro={
                    <>
                        ¿Dar de baja a <strong>{studentName}</strong> de esta materia? También se da de baja de sus
                        submaterias, y sus calificaciones en ellas se eliminan.
                    </>
                }
                courses={
                    unenrollTarget
                        ? [
                              {
                                  key: unenrollTarget.course.root.course_id,
                                  name: unenrollTarget.course.root.name,
                                  detail: unenrollTarget.course.root.group_id,
                                  grades: unenrollTarget.grades,
                              },
                          ]
                        : []
                }
                saving={!!busy}
                onCancel={() => setUnenrollTarget(null)}
                onConfirm={async () => {
                    const target = unenrollTarget;
                    setUnenrollTarget(null);
                    if (target) await unenroll(target.course);
                }}
            />
        </>
    );
}
