import { formatDate } from "../constants";
import { UncoveredTerm } from "../lib/configForm";

const SHOWN = 5;

export const termName = ({ term }: UncoveredTerm) =>
    `${term.academic_year_id} · ${term.description || term.term_id}${term.academic_program_id ? ` (${term.academic_program_id})` : ""}`;

// Open terms that opened before the config's date and that no config
// reaches: what happens to them and how to include them. `plan`: of a
// curriculum's config, whose terms keep the general config.
export function UncoveredTermsAlert({
    uncovered,
    effectiveDate,
    plan = false,
}: {
    uncovered: UncoveredTerm[];
    effectiveDate: string;
    plan?: boolean;
}) {
    if (!uncovered.length) return null;
    const rest = uncovered.length - SHOWN;
    const one = uncovered.length === 1;
    return (
        <div className={`alert mt-4 items-start ${plan ? "alert-info" : "alert-warning"}`}>
            <span className="iconify lucide--calendar-x size-5 shrink-0"></span>
            <div className="text-sm">
                <p>
                    {one ? "Este periodo abierto abrió" : "Estos periodos abiertos abrieron"} antes del{" "}
                    {formatDate(effectiveDate)}
                    {plan
                        ? `: sus cursos siguen con la configuración heredada, no con esta.`
                        : ` y ninguna configuración ${one ? "lo" : "los"} cubre: sus cursos se capturan con la escala del plan de estudios y sin límite de decimales.`}
                </p>
                <ul className="mt-1 list-disc pl-5">
                    {uncovered.slice(0, SHOWN).map((item) => (
                        <li key={`${item.term.academic_year_id}-${item.term.term_id}`}>
                            {termName(item)}: abrió el {formatDate(item.opens)}
                        </li>
                    ))}
                    {rest > 0 && <li>y {rest} más</li>}
                </ul>
                <p className="mt-1">
                    Para que usen esta configuración, pon una fecha efectiva igual o anterior al{" "}
                    <b>{formatDate(uncovered[0].opens)}</b>.
                </p>
            </div>
        </div>
    );
}
