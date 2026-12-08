import { SelectOption } from "../hooks/useAcademicOptions";
import { GroupNarrowing } from "../hooks/useCoreGroups";
import { SelectField } from "./FormFields";
import { ToolbarSelect } from "./ToolbarSelect";

interface GroupNarrowingFieldsProps {
    values: GroupNarrowing;
    programs: SelectOption[];
    modalities: SelectOption[];
    programYears: SelectOption[];
    onChange: (field: keyof GroupNarrowing, value: string) => void;
    // Fewest values a select needs to be shown (default 2: with one it would
    // not narrow anything; 1 shows every program/modality/grade that exists).
    minOptions?: number;
    // Offered from the catalogs, the grades of exactly what is chosen (see
    // useGroupNarrowing's `fromCatalog`): every select with a value is shown,
    // and with no grade, what to choose first.
    fromCatalog?: boolean;
    gradeAsk?: string | null;
    // as a list's toolbar filters (small selects, their name above)
    compact?: boolean;
}

// Program, modality and grade selects that narrow a group list. A select is
// shown only when it has at least `minOptions` values (the grade also when
// it asks to choose something first).
export function GroupNarrowingFields({
    values,
    programs,
    modalities,
    programYears,
    onChange,
    minOptions = 2,
    fromCatalog = false,
    gradeAsk = null,
    compact = false,
}: GroupNarrowingFieldsProps) {
    const fewest = fromCatalog ? 1 : minOptions;
    const Field = compact ? ToolbarSelect : SelectField;
    return (
        <>
            {programs.length >= fewest && (
                <Field
                    label="Programa"
                    value={values.programId}
                    options={programs}
                    onChange={(value) => onChange("programId", value)}
                    placeholder="Todos los programas"
                />
            )}
            {modalities.length >= fewest && (
                <Field
                    label="Modalidad"
                    value={values.modalityId}
                    options={modalities}
                    onChange={(value) => onChange("modalityId", value)}
                    placeholder="Todas las modalidades"
                />
            )}
            {(programYears.length >= fewest || !!gradeAsk) && (
                <Field
                    label="Grado"
                    value={values.programYearKey}
                    options={programYears}
                    onChange={(value) => onChange("programYearKey", value)}
                    placeholder={gradeAsk ?? "Todos los grados"}
                    disabled={!!gradeAsk}
                />
            )}
        </>
    );
}
