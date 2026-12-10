import { SelectOption } from "../hooks/useAcademicOptions";
import { GroupNarrowing } from "../hooks/useCoreGroups";
import { SelectField } from "./FormFields";
import { ToolbarSelect } from "./ToolbarSelect";

interface GroupNarrowingFieldsProps {
    // the values with the single options taken (useGroupNarrowing's `values`)
    values: GroupNarrowing;
    programs: SelectOption[];
    modalities: SelectOption[];
    programYears: SelectOption[];
    onChange: (field: keyof GroupNarrowing, value: string) => void;
    // what to choose before a grade (useGroupNarrowing's `gradeAsk`)
    gradeAsk?: string | null;
    // as a list's toolbar filters (small selects, their name above)
    compact?: boolean;
}

// Program, modality and grade selects below the stage (see
// useGroupNarrowing). A select is shown when it has options: with a single
// one, disabled, with that one taken; with none, not shown (the grade also
// when it asks to choose something first).
export function GroupNarrowingFields({
    values,
    programs,
    modalities,
    programYears,
    onChange,
    gradeAsk = null,
    compact = false,
}: GroupNarrowingFieldsProps) {
    const Field = compact ? ToolbarSelect : SelectField;
    return (
        <>
            {programs.length > 0 && (
                <Field
                    label="Programa"
                    value={values.programId}
                    options={programs}
                    onChange={(value) => onChange("programId", value)}
                    placeholder="Elige el programa"
                    disabled={programs.length === 1}
                />
            )}
            {modalities.length > 0 && (
                <Field
                    label="Modalidad"
                    value={values.modalityId}
                    options={modalities}
                    onChange={(value) => onChange("modalityId", value)}
                    placeholder="Elige la modalidad"
                    disabled={modalities.length === 1}
                />
            )}
            {(programYears.length > 0 || !!gradeAsk) && (
                <Field
                    label="Grado"
                    value={values.programYearKey}
                    options={programYears}
                    onChange={(value) => onChange("programYearKey", value)}
                    placeholder={gradeAsk ?? "Todos los grados"}
                    disabled={!!gradeAsk || programYears.length === 1}
                />
            )}
        </>
    );
}
