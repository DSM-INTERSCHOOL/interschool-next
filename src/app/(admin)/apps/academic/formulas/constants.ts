export const FORMULAS_PATH = "/apps/academic/formulas";

export const formulaCreatePath = () => `${FORMULAS_PATH}/create`;

export const formulaEditPath = (formulaId: string) => `${FORMULAS_PATH}/${encodeURIComponent(formulaId)}`;

// The fields of a grade, by their letter in formulas.
export const FORMULA_FIELDS: { code: string; label: string }[] = [
    { code: "C", label: "Calificación" },
    { code: "F", label: "Faltas" },
    { code: "D", label: "Disciplina" },
    { code: "E1", label: "Extra 1" },
    { code: "E2", label: "Extra 2" },
    { code: "E3", label: "Extra 3" },
    { code: "N", label: "Nota" },
    { code: "R", label: "Retroalimentación" },
];

export const fieldLabel = (code: string) => FORMULA_FIELDS.find((field) => field.code === code)?.label ?? code;

// Fields in the order of the grades screen (C, F, D, E1-E3, N, R), not in the
// order the formula assigns them.
const FIELD_ORDER = FORMULA_FIELDS.map((field) => field.code);
export const sortFields = (codes: string[]) =>
    [...codes].sort(
        (a, b) =>
            (FIELD_ORDER.indexOf(a) + 1 || FIELD_ORDER.length + 1) -
            (FIELD_ORDER.indexOf(b) + 1 || FIELD_ORDER.length + 1),
    );

export const FORMULA_EXAMPLE = `# Con derecho: faltas de los periodos 1 a 4 hasta 20 y taller mayor a 30
faltas = SUMA(F__1:F__4)
taller = SUMA(BTALLER!C__1:C__5)
suma   = SUMA(C__1:C__3)
C = SI(Y(faltas <= 20, taller > 30),
       SI(suma > 9,
          REDONDEAR(suma; HALF_UP, 0),
          (PROM(C__1:C__3) + C__4) / 2),
       MARCA("SD"))
F = faltas
N = SI(VACIO(BTALLER!C__1), "Sin taller", "")
`;

// "2026-12-03T18:20:00.123+00:00" -> "03/12/2026 12:20" (local time)
export const formatTimestamp = (value?: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
};
