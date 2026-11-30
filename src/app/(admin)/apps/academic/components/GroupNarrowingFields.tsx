import { SelectOption } from "../hooks/useAcademicOptions";
import { GroupNarrowing } from "../hooks/useCoreGroups";
import { SelectField } from "./FormFields";

interface GroupNarrowingFieldsProps {
    values: GroupNarrowing;
    programs: SelectOption[];
    modalities: SelectOption[];
    programYears: SelectOption[];
    onChange: (field: keyof GroupNarrowing, value: string) => void;
    // Fewest values a select needs to be shown (default 2: with one it would
    // not narrow anything; 1 shows every program/modality/grade that exists).
    minOptions?: number;
}

// Program, modality and grade selects that narrow a group list. A select is
// shown only when it has at least `minOptions` values.
export function GroupNarrowingFields({
    values,
    programs,
    modalities,
    programYears,
    onChange,
    minOptions = 2,
}: GroupNarrowingFieldsProps) {
    return (
        <>
            {programs.length >= minOptions && (
                <SelectField
                    label="Programa"
                    value={values.programId}
                    options={programs}
                    onChange={(value) => onChange("programId", value)}
                    placeholder="Todos los programas"
                />
            )}
            {modalities.length >= minOptions && (
                <SelectField
                    label="Modalidad"
                    value={values.modalityId}
                    options={modalities}
                    onChange={(value) => onChange("modalityId", value)}
                    placeholder="Todas las modalidades"
                />
            )}
            {programYears.length >= minOptions && (
                <SelectField
                    label="Grado"
                    value={values.programYearKey}
                    options={programYears}
                    onChange={(value) => onChange("programYearKey", value)}
                    placeholder="Todos los grados"
                />
            )}
        </>
    );
}
