import { CampusSelection } from "../hooks/useCampuses";
import { SelectField } from "./FormFields";

interface CampusFieldProps {
    campus: CampusSelection;
    // after the campus changes (to clear the filters below it)
    onChange?: (campusId: string) => void;
    className?: string;
    // as the list screens' toolbar filters (a small select, its name above)
    compact?: boolean;
    // compact, without its name (toolbars whose selects have none)
    bare?: boolean;
}

// "Plantel": the first filter of a screen (after the cycle). Not shown with a
// single campus (it's assumed), nor when the stage says the campus (each
// campus has stages of its own: choosing the stage is choosing the campus).
export function CampusField({ campus, onChange, className, compact, bare }: CampusFieldProps) {
    if (campus.options.length <= 1 || campus.byStage || campus.loading) return null;
    const change = (value: string) => {
        campus.setCampusId(value);
        onChange?.(value);
    };
    if (compact || bare) {
        const select = (
            <select
                className="select select-sm w-full sm:w-48"
                value={campus.campusId}
                onChange={(e) => change(e.target.value)}
                aria-label="Filtrar por plantel">
                <option value="">Elige el plantel</option>
                {campus.options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        );
        if (bare) return select;
        return (
            <div className={`flex w-full flex-col gap-1 sm:w-48 ${className ?? ""}`}>
                <span className="text-base-content/70 text-sm">Plantel</span>
                {select}
            </div>
        );
    }
    return (
        <SelectField
            label="Plantel"
            value={campus.campusId}
            options={campus.options}
            placeholder="Elige el plantel"
            className={className}
            onChange={change}
        />
    );
}
