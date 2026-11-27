import { TeacherRef } from "../lib/teachers";

// Fixed width for the teacher's key (person_internal_id), so names line up
// whatever the key's length.
export const TEACHER_KEY_WIDTH = "w-[7ch]";

interface TeacherTagProps {
    teacher: TeacherRef;
    disabled?: boolean;
    onRemove?: () => void;
}

// A course's teacher: its key (person_internal_id) and name, with an optional
// button to remove it.
export function TeacherTag({ teacher, disabled, onRemove }: TeacherTagProps) {
    const label = `${teacher.personId} · ${teacher.name}`;
    return (
        <span className="badge badge-primary badge-soft h-auto max-w-full gap-1 py-0.5" title={label}>
            <span className={`${TEACHER_KEY_WIDTH} shrink-0 font-mono text-xs`}>{teacher.personId || "—"}</span>
            <span className="truncate">{teacher.name}</span>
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
