import { IMedicalConsultationCategory } from "@/interfaces/IMedicalCategory";
import api from "./api";
import { IMedicalSupply } from "@/interfaces/IMedicalSupply";
import { IPersonResponse } from "@/interfaces/IPerson";
import courseApi from "./courseApi";

// course-graph's students of the school. courseApi's base URL is
// NEXT_PUBLIC_API_COURSE_URL (it already ends in /schools) and it sends the
// user's token, so paths start with /{schoolId}/...
export const findAll = async (
  schoolId: string,
  page?: number,
  per_page?: number
) => {
  const response = await courseApi.get<IPersonResponse>(`/${schoolId}/persons`, {
    params: { filters: "person_type:eq:STUDENT", order_by: "second_name" },
  });
  return response.data.data;
};
