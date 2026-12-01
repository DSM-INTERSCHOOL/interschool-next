import { formatDate } from "../constants";
import { UncoveredTerm } from "../lib/configForm";

const SHOWN = 5;

export const termName = ({ term }: UncoveredTerm) =>
    `${term.academic_year_id} · ${term.description || term.term_id}${term.academic_program_id ? ` (${term.academic_program_id})` : ""}`;

// Open terms that opened before the config's date and that no config
// reaches: what happens to them and how to include them.
export function UncoveredTermsAlert({
    uncovered,
    effectiveDate,
}: {
    uncovered: UncoveredTerm[];
    effectiveDate: string;
}) {
    if (!uncovered.length) return null;
    const rest = uncovered.length - SHOWN;
    return (
        <div className="alert alert-warning mt-4 items-start">
            <span className="iconify lucide--calendar-x size-5 shrink-0"></span>
            <div className="text-sm">
                <p>
                    {uncovered.length === 1 ? "Este periodo abierto abrió" : "Estos periodos abiertos abrieron"} antes
                    del {formatDate(effectiveDate)} y ninguna configuración {uncovered.length === 1 ? "lo" : "los"}{" "}
                    cubre: sus cursos se capturan con la escala del plan de estudios y sin límite de decimales.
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
