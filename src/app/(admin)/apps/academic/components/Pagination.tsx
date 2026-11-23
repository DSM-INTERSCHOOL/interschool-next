"use client";

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

// Page numbers to show around the current one, with "…" gaps:
// 1 … 4 5 [6] 7 8 … 20
const pageWindow = (page: number, totalPages: number): (number | "gap")[] => {
    const pages = new Set<number>([1, totalPages]);
    for (let p = page - 2; p <= page + 2; p++) if (p >= 1 && p <= totalPages) pages.add(p);
    const sorted = Array.from(pages).sort((a, b) => a - b);
    const out: (number | "gap")[] = [];
    sorted.forEach((p, i) => {
        if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
        out.push(p);
    });
    return out;
};

interface PaginationProps {
    page: number;
    totalPages: number;
    pageSize: number;
    loading?: boolean;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
}

// The course-graph API returns total_pages (no total row count), so this
// shows "Página X de Y" instead of a row range.
export function Pagination({ page, totalPages, pageSize, loading, onPageChange, onPageSizeChange }: PaginationProps) {
    return (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-base-content/60 flex items-center gap-2 text-sm">
                <span className="whitespace-nowrap">
                    Página {page} de {Math.max(1, totalPages)}
                </span>
                <select
                    className="select select-bordered select-xs"
                    value={pageSize}
                    onChange={(e) => onPageSizeChange(Number(e.target.value))}
                    aria-label="Registros por página">
                    {PAGE_SIZE_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                            {n} por página
                        </option>
                    ))}
                </select>
                {loading && <span className="loading loading-spinner loading-xs"></span>}
            </div>

            {totalPages > 1 && (
                <div className="join">
                    <button
                        type="button"
                        className="btn btn-sm join-item"
                        disabled={page <= 1 || loading}
                        onClick={() => onPageChange(page - 1)}
                        aria-label="Página anterior">
                        <span className="iconify lucide--chevron-left size-4"></span>
                    </button>
                    {pageWindow(page, totalPages).map((p, i) =>
                        p === "gap" ? (
                            <button key={`gap-${i}`} type="button" className="btn btn-sm join-item btn-disabled">
                                …
                            </button>
                        ) : (
                            <button
                                key={p}
                                type="button"
                                className={`btn btn-sm join-item ${p === page ? "btn-primary" : ""}`}
                                disabled={loading}
                                onClick={() => onPageChange(p)}>
                                {p}
                            </button>
                        ),
                    )}
                    <button
                        type="button"
                        className="btn btn-sm join-item"
                        disabled={page >= totalPages || loading}
                        onClick={() => onPageChange(page + 1)}
                        aria-label="Página siguiente">
                        <span className="iconify lucide--chevron-right size-4"></span>
                    </button>
                </div>
            )}
        </div>
    );
}
