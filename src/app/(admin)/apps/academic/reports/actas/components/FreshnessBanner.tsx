import { Freshness } from "@/interfaces/IAcademicReport";

// Grades reach the reports a moment after they're saved (they're copied to
// the academic record in the background): while some are on their way the
// screen says so and reads again.
export const isPending = (freshness?: Freshness | null) =>
    !!freshness && ((freshness.pending ?? 0) > 0 || (freshness.recalc_pending ?? 0) > 0);

export function FreshnessBanner({ freshness }: { freshness: Freshness }) {
    const asOf = freshness.as_of ? new Date(freshness.as_of).toLocaleString() : null;
    if (freshness.error)
        return (
            <div className="alert alert-warning text-sm">
                <span className="iconify lucide--alert-triangle size-5"></span>
                No se pudo saber si hay calificaciones por llegar ({freshness.error}).
                {asOf ? ` Datos al ${asOf}.` : ""}
            </div>
        );
    if (isPending(freshness)) {
        const parts = [
            freshness.pending ? `${freshness.pending} cambios por sincronizar` : null,
            freshness.recalc_pending ? `${freshness.recalc_pending} periodos por calcular` : null,
        ].filter(Boolean);
        return (
            <div className="alert alert-info text-sm">
                <span className="loading loading-spinner loading-sm"></span>
                Hay calificaciones recientes en camino ({parts.join(", ")}); se actualiza sola.
                {asOf ? ` Datos al ${asOf}.` : ""}
            </div>
        );
    }
    return (
        <div className="text-base-content/60 flex items-center gap-1 text-xs">
            <span className="iconify lucide--check size-4"></span>
            Al día{asOf ? ` · última calificación recibida el ${asOf}` : ""}.
        </div>
    );
}
