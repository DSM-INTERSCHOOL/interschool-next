import {
    FormulaCreate,
    FormulaFields,
    FormulaHelp,
    FormulaPreview,
    FormulaRead,
    FormulaRecalcResult,
    FormulaValidation,
    TermRecalcResult,
} from "@/interfaces/IFormula";
import { TermKey } from "@/interfaces/ITerm";

import courseApi from "./courseApi";

interface ServiceArgs {
    schoolId: string | number | null;
}

const formulasPath = (schoolId: ServiceArgs["schoolId"]) => `/${schoolId}/formulas`;

const formulaPath = (schoolId: ServiceArgs["schoolId"], formulaId: string) =>
    `${formulasPath(schoolId)}/${encodeURIComponent(formulaId)}`;

// The catalog of formulas, each with the terms that use it.
export const getFormulas = async ({ schoolId }: ServiceArgs): Promise<FormulaRead[]> => {
    const response = await courseApi.get<FormulaRead[]>(formulasPath(schoolId));
    return response.data;
};

export const getFormula = async ({
    schoolId,
    formulaId,
}: ServiceArgs & { formulaId: string }): Promise<FormulaRead> => {
    const response = await courseApi.get<FormulaRead>(formulaPath(schoolId, formulaId));
    return response.data;
};

export const createFormula = async ({ schoolId, dto }: ServiceArgs & { dto: FormulaCreate }): Promise<FormulaRead> => {
    const response = await courseApi.post<FormulaRead>(formulasPath(schoolId), dto);
    return response.data;
};

// Its key doesn't change; the terms that use it read what it reads now.
export const updateFormula = async ({
    schoolId,
    formulaId,
    dto,
}: ServiceArgs & { formulaId: string; dto: FormulaFields }): Promise<FormulaRead> => {
    const response = await courseApi.put<FormulaRead>(formulaPath(schoolId, formulaId), dto);
    return response.data;
};

// Refused while a term uses it.
export const deleteFormula = async ({ schoolId, formulaId }: ServiceArgs & { formulaId: string }) => {
    await courseApi.delete(formulaPath(schoolId, formulaId));
};

export const validateFormula = async ({
    schoolId,
    expression,
}: ServiceArgs & { expression: string }): Promise<FormulaValidation> => {
    const response = await courseApi.post<FormulaValidation>(`${formulasPath(schoolId)}/validate`, { expression });
    return response.data;
};

export const getFormulaHelp = async ({ schoolId }: ServiceArgs): Promise<FormulaHelp> => {
    const response = await courseApi.get<FormulaHelp>(`/${schoolId}/formulas-help`);
    return response.data;
};

// The formula for a student in each of their courses of the year (nothing is saved).
export const previewFormula = async ({
    schoolId,
    expression,
    academicYearId,
    personId,
}: ServiceArgs & { expression: string; academicYearId: string; personId: string }): Promise<FormulaPreview> => {
    const response = await courseApi.post<FormulaPreview>(`${formulasPath(schoolId)}/preview`, {
        expression,
        academic_year_id: academicYearId,
        person_id: personId,
    });
    return response.data;
};

// The grades of every term that uses the formula (dryRun: only how many).
export const recalculateFormula = async ({
    schoolId,
    formulaId,
    dryRun = false,
}: ServiceArgs & { formulaId: string; dryRun?: boolean }): Promise<FormulaRecalcResult> => {
    const response = await courseApi.post<FormulaRecalcResult>(
        `${formulaPath(schoolId, formulaId)}/recalculate`,
        null,
        {
            params: { dry_run: dryRun },
        },
    );
    return response.data;
};

// The grades of a term in FORMULA mode (dryRun: only how many).
export const recalculateFormulaTerm = async ({
    schoolId,
    academicYearId,
    academicStageId,
    termId,
    campusId,
    dryRun = false,
}: ServiceArgs & TermKey & { dryRun?: boolean }): Promise<TermRecalcResult> => {
    const response = await courseApi.post<TermRecalcResult>(
        `/${schoolId}/academic-years/${encodeURIComponent(academicYearId)}/academic-stages/${encodeURIComponent(
            academicStageId,
        )}/terms/${encodeURIComponent(termId)}/recalculate`,
        null,
        { params: { dry_run: dryRun, ...(campusId ? { campus_id: campusId } : {}) } },
    );
    return response.data;
};

// A filtered term's condition (the formulas' language, its last line true or false).
export const validateTermFilter = async ({
    schoolId,
    expression,
}: ServiceArgs & { expression: string }): Promise<FormulaValidation> => {
    const response = await courseApi.post<FormulaValidation>(`/${schoolId}/term-filters/validate`, { expression });
    return response.data;
};

export interface TermFilterPreview {
    course_id: string;
    name?: string | null;
    passing: number;
    total: number;
    students: {
        person_id: string;
        person_name?: string | null;
        passes: boolean | null;
        error: FormulaValidation["error"];
        reads: { ref: string; value: unknown }[];
    }[];
}

// The condition for each student of a course: who the filtered term would show (nothing is saved).
export const previewTermFilter = async ({
    schoolId,
    expression,
    courseId,
}: ServiceArgs & { expression: string; courseId: string }): Promise<TermFilterPreview> => {
    const response = await courseApi.post<TermFilterPreview>(`/${schoolId}/term-filters/preview`, {
        expression,
        course_id: courseId,
    });
    return response.data;
};
