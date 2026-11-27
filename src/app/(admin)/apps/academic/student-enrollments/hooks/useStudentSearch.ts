import { useEffect, useState } from "react";

import { CoreStudentResult } from "@/interfaces/IEnrollment";
import { getApiErrorMessage } from "@/lib/apiError";
import { searchCoreStudents } from "@/services/group-student.service";

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;

// Student search against the core (name, email or id), debounced. Another
// core search (e.g. teachers) can be passed; it must be a stable function.
export const useStudentSearch = (
    search: (term: string) => Promise<CoreStudentResult[]> = searchCoreStudents,
    errorMessage = "No se pudo buscar al alumno",
) => {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<CoreStudentResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const term = query.trim();
        if (term.length < MIN_QUERY_LENGTH) {
            setResults([]);
            setLoading(false);
            setError(null);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setError(null);
        const timer = setTimeout(() => {
            search(term)
                .then((items) => !cancelled && setResults(items))
                .catch((err) => !cancelled && setError(getApiErrorMessage(err, errorMessage)))
                .finally(() => !cancelled && setLoading(false));
        }, DEBOUNCE_MS);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query, search, errorMessage]);

    return { query, setQuery, results, loading, error, tooShort: query.trim().length < MIN_QUERY_LENGTH };
};
