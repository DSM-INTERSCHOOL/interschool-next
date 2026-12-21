import { useEffect } from "react";

// Asks before leaving the page while there are unsaved changes.
export const useUnsavedWarning = (active: boolean) => {
    useEffect(() => {
        if (!active) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [active]);
};
