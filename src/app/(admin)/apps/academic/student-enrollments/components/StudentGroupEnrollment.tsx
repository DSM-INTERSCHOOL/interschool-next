"use client";

import { useEffect, useState } from "react";

import { GroupStudent } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { getStudentGroupEnrollments } from "@/services/group-student.service";

import { ErrorAlert } from "../../components/FormFields";
import { GroupEnrollmentDetails } from "./GroupEnrollmentDetails";

interface StudentGroupEnrollmentProps {
    coreYearId: number | undefined; // core ids
    coreStudentId: number | undefined;
    yearValue: string;
    showContact?: boolean; // the student's id and email
}

// The student's group enrollment in the year (core), loaded on its own.
export function StudentGroupEnrollment({
    coreYearId,
    coreStudentId,
    yearValue,
    showContact = true,
}: StudentGroupEnrollmentProps) {
    const [rows, setRows] = useState<GroupStudent[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setRows([]);
        setError(null);
        if (coreYearId == null || coreStudentId == null) return;
        let cancelled = false;
        setLoading(true);
        getStudentGroupEnrollments({ academicYearId: coreYearId, personId: coreStudentId })
            .then((data) => !cancelled && setRows(data))
            .catch(
                (err) =>
                    !cancelled &&
                    setError(getApiErrorMessage(err, "Error al consultar la inscripción a grupo del alumno")),
            )
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [coreYearId, coreStudentId]);

    return (
        <div className="mt-4">
            <ErrorAlert message={error} />
            {loading ? (
                <span className="loading loading-spinner loading-sm"></span>
            ) : error ? null : rows.length === 0 ? (
                <div className="alert alert-warning">
                    <span className="iconify lucide--alert-triangle size-5"></span>
                    <div>El alumno no tiene inscripción a grupo en este ciclo en el sistema central.</div>
                </div>
            ) : (
                <div className="space-y-4">
                    {rows.map((row, i) => (
                        <div key={row.enrollment_id ?? i} className={i > 0 ? "border-base-300 border-t pt-4" : ""}>
                            <GroupEnrollmentDetails enrollment={row} yearValue={yearValue} showContact={showContact} />
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
