import { TEACHER_ROLE_OPTIONS, TeacherRef, TeacherRole, teacherRoleLabel } from "../lib/teachers";

// Fixed width for the teacher's key (person_internal_id), so names line up
// whatever the key's length.
export const TEACHER_KEY_WIDTH = "w-[7ch]";

interface TeacherTagProps {
    teacher: TeacherRef;
    disabled?: boolean;
    onRemove?: () => void;
    // with it, its role can be changed here
    onRoleChange?: (role: TeacherRole) => void;
}

// A course's teacher: its key (person_internal_id), name and role (titular,
// adjunto, asistente), with optional controls to change the role or remove it.
export function TeacherTag({ teacher, disabled, onRemove, onRoleChange }: TeacherTagProps) {
    const label = `${teacher.personId} · ${teacher.name} (${teacherRoleLabel(teacher.role)})`;
    return (
        <span
            className={`badge badge-soft h-auto max-w-full gap-1 py-0.5 ${
                teacher.role === "TITULAR" ? "badge-primary" : "badge-secondary"
            }`}
            title={label}>
            <span className={`${TEACHER_KEY_WIDTH} shrink-0 font-mono text-xs`}>{teacher.personId || "—"}</span>
            <span className="truncate">{teacher.name}</span>
            {onRoleChange ? (
                <select
                    className="shrink-0 cursor-pointer bg-transparent text-xs opacity-80"
                    value={teacher.role}
                    disabled={disabled}
                    aria-label={`Rol de ${teacher.name}`}
                    onChange={(e) => onRoleChange(e.target.value as TeacherRole)}>
                    {TEACHER_ROLE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            ) : (
                <span className="shrink-0 text-xs opacity-70">{teacherRoleLabel(teacher.role)}</span>
            )}
            {onRemove && (
                <button
                    type="button"
                    className="shrink-0 cursor-pointer opacity-60 hover:opacity-100"
                    title={`Quitar a ${label}`}
                    aria-label={`Quitar a ${label}`}
                    disabled={disabled}
                    onClick={onRemove}>
                    <span className="iconify lucide--x size-3"></span>
                </button>
            )}
        </span>
    );
}
