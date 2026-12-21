import api from "./api";
import { getOrgConfig } from "@/lib/orgConfig";
import {
  IAcademicYear,
  IAcademicYearParams,
  AcademicYearFilter
} from "@/interfaces/IAcademicYear";

/**
 * Get academic years for a school
 * @param params - Query parameters for filtering academic years
 * @returns Promise<IAcademicYear[]> - Array of academic years
 */
export const getAcademicYears = async (
  params?: IAcademicYearParams
): Promise<IAcademicYear[]> => {
  try {
    const { schoolId } = getOrgConfig();
    // Always include date_filter_type=ACTUALES parameter
    const requestParams = {
      ...params,
      date_filter_type: "ACTUALES"
    };

    const response = await api.get(`/${schoolId}/academic-years`, { params: requestParams });
    
    return response.data;
  } catch (error) {
    console.error("Error fetching academic years:", error);
    throw new Error("Failed to fetch academic years");
  }
};

/**
 * Get currently active/vigent academic years
 * @returns Promise<IAcademicYear[]> - Array of active academic years
 */
export const getActiveAcademicYears = async (): Promise<IAcademicYear[]> => {
  return getAcademicYears({ academic_year: AcademicYearFilter.VIGENTES });
};


/**
 * Get the school's in-force academic years: the current ones and the upcoming
 * ones (core date_filter_type=VIGENTES: effective_end_date >= today). Past
 * years are left out.
 * @returns Promise<IAcademicYear[]> - Array of academic years
 */
export const getVigentAcademicYears = async (): Promise<IAcademicYear[]> => {
  const { schoolId } = getOrgConfig();
  const response = await api.get(`/${schoolId}/academic-years`, {
    params: { date_filter_type: "VIGENTES" },
  });
  return response.data;
};

/**
 * Get all the school's academic years, past ones included (no date filter):
 * for the screens that look back, like the reports.
 * @returns Promise<IAcademicYear[]> - Array of academic years
 */
export const getAllAcademicYears = async (): Promise<IAcademicYear[]> => {
  const { schoolId } = getOrgConfig();
  const response = await api.get(`/${schoolId}/academic-years`, {
    params: { limit: 1000 },
  });
  return response.data;
};
