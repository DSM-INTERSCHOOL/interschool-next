import { SelectOption } from "../hooks/useAcademicOptions";
import { GroupNarrowing } from "../hooks/useCoreGroups";
import { SelectField } from "./FormFields";

interface GroupNarrowingFieldsProps {
    values: GroupNarrowing;
    programs: SelectOption[];
    modalities: SelectOption[];
    programYears: SelectOption[];
    onChange: (field: keyof GroupNarrowing, value: string) => void;
}

// Program, modality and grade selects that narrow a group list. A select is
// shown only when it has two or more values; with one it would not narrow
// anything.
export function GroupNarrowingFields({
    values,
    programs,
    modalities,
    programYears,
    onChange,
}: GroupNarrowingFieldsProps) {
    return (
        <>
            {programs.length > 1 && (
                <SelectField
                    label="Programa"
                    value={values.programId}
                    options={programs}
                    onChange={(value) => onChange("programId", value)}
                    placeholder="Todos los programas"
                />
            )}
            {modalities.length > 1 && (
                <SelectField
                    label="Modalidad"
                    value={values.modalityId}
                    options={modalities}
                    onChange={(value) => onChange("modalityId", value)}
                    placeholder="Todas las modalidades"
                />
            )}
            {programYears.length > 1 && (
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
