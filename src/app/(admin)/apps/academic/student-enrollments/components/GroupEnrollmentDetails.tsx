import { AppLink as Link } from "@/components/AppLink";
import { GroupStudent } from "@/interfaces/IEnrollment";

import { groupCoursesPath } from "../../groups/constants";

const SHIFT_LABELS: Record<string, string> = {
    MAT: "Matutino",
    MATUTINO: "Matutino",
    VES: "Vespertino",
    VESPERTINO: "Vespertino",
};

// "description (key)", or whichever of the two exists.
const describe = (description?: string | null, key?: string | null) =>
    description && key && description !== key ? `${description} (${key})` : description || key || "—";

const formatDate = (value?: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

const Item = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div>
        <dt className="text-base-content/60 text-xs">{label}</dt>
        <dd className="font-medium">{children}</dd>
    </div>
);

// The student's group enrollment in the academic year (core): placement and
// enrollment data.
export function GroupEnrollmentDetails({
    enrollment,
    yearValue,
    showContact = true,
}: {
    enrollment: GroupStudent;
    yearValue: string;
    // the student's id (matrícula) and email
    showContact?: boolean;
}) {
    const groupKey = enrollment.academic_group_key ?? "";
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm md:grid-cols-4">
            <Item label="Nivel">{describe(enrollment.academic_stage_description, enrollment.academic_stage_key)}</Item>
            <Item label="Programa">
                {describe(enrollment.academic_program_description, enrollment.academic_program_key)}
            </Item>
            <Item label="Modalidad">
                {describe(enrollment.academic_modality_description, enrollment.academic_modality_key)}
            </Item>
            <Item label="Grado">{describe(enrollment.program_year_description, enrollment.program_year_key)}</Item>
            <Item label="Grupo">
                {groupKey ? (
                    <Link href={groupCoursesPath(groupKey, yearValue)} className="link link-hover">
                        {describe(enrollment.academic_group_label, groupKey)}
                    </Link>
                ) : (
                    "—"
                )}
            </Item>
            <Item label="Turno">{enrollment.shift ? (SHIFT_LABELS[enrollment.shift] ?? enrollment.shift) : "—"}</Item>
            <Item label="Estatus">
                {enrollment.enrollment_status ? (
                    <span
                        className={`badge badge-sm ${enrollment.enrollment_status === "ACTIVA" ? "badge-success" : "badge-ghost"}`}>
                        {enrollment.enrollment_status}
                    </span>
                ) : (
                    "—"
                )}
            </Item>
            <Item label="Fecha de inscripción">{formatDate(enrollment.enrollment_date)}</Item>
            {enrollment.curriculum_id && <Item label="Plan de estudios">{enrollment.curriculum_id}</Item>}
            {showContact && (
                <Item label="Matrícula">{enrollment.legacy_person_id || enrollment.person_internal_id}</Item>
            )}
            {showContact && enrollment.email && <Item label="Correo">{enrollment.email}</Item>}
        </dl>
    );
}
