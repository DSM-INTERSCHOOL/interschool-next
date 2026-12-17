// Legacy (Payara) screens served under the app's own host, for the schools
// listed here: the browser only ever talks to the app (e.g.
// app.interschool.mx), middleware.ts rewrites the legacy contexts' paths to
// the school's legacy origin (e.g. https://mt.emlider.apis.idsm.xyz, never
// shown to the browser), so the legacy cookies are first-party and the
// iframe is same-origin. Schools not listed keep loading the legacy from
// their portal subdomain (orgsMap), as before.

// The legacy webapps (Payara contexts) the menu's permissions point to.
export const LEGACY_CONTEXTS = [
    "ISMeta",
    "ISAlumno",
    "ISProfesor",
    "ISAcademico",
    "ISCatalogo",
    "ISReportes",
    "ISProspectacion",
    "ISFinanzas",
    "ISDisciplina",
    "ISFacturaElectronica",
    "ISPos",
];

export const LEGACY_CONTEXT_RE = new RegExp(`^/(${LEGACY_CONTEXTS.join("|")})(/|$)`);

// school id -> its legacy origins (scheme://host[:port], no path) by
// portal: MT (admin: ISMeta and every other context), ST (ISAlumno), TC
// (ISProfesor). A plain string is the origin of all three.
type Origins = string | Partial<Record<"MT" | "ST" | "TC", string>>;

const ORIGINS: Record<string, Origins> = {
    "1020": {
        MT: "https://mt.emlider.idsm.xyz",
        ST: "https://al.emlider.idsm.xyz",
        TC: "https://pr.emlider.idsm.xyz",
    },
};

// NEXT_PUBLIC_LEGACY_PROXY_ORIGINS (JSON, same shape) adds to or overrides
// ORIGINS: for local tests and to switch a school without a code change.
const fromEnv = (): Record<string, Origins> => {
    try {
        return JSON.parse(process.env.NEXT_PUBLIC_LEGACY_PROXY_ORIGINS || "{}");
    } catch {
        return {};
    }
};

const portalOf = (pathname: string): "MT" | "ST" | "TC" =>
    pathname.startsWith("/ISAlumno") ? "ST" : pathname.startsWith("/ISProfesor") ? "TC" : "MT";

/** The school's legacy origin for the path's context (its portal's), or
 *  null when the school's legacy isn't served under this host. */
export const legacyProxyOrigin = (schoolId?: string | null, pathname: string = "/ISMeta"): string | null => {
    if (!schoolId) return null;
    const origins = { ...ORIGINS, ...fromEnv() }[schoolId];
    if (!origins) return null;
    if (typeof origins === "string") return origins;
    return origins[portalOf(pathname)] || origins.MT || null;
};
