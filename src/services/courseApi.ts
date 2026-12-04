import axios from "axios";

import { getDeviceId } from "@/lib/deviceId";
import { getOrgConfig } from "@/lib/orgConfig";
import { useAuthStore } from "@/store/useAuthStore";

// Course-graph API (academic module: subjects, curriculums, courses, grades…).
// NEXT_PUBLIC_API_COURSE_URL already ends in /schools, so paths start with
// /{schoolId}/...
const courseApi = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_COURSE_URL,
    headers: {
        "Content-Type": "application/json",
    },
});

// Interceptor para agregar el token, x-url-origin y x-device-id a todas las peticiones
courseApi.interceptors.request.use(
    (config) => {
        const { token, personId } = useAuthStore.getState();
        const { portalName } = getOrgConfig();

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        if (portalName) {
            config.headers["x-url-origin"] = portalName;
        }

        config.headers["x-device-id"] = getDeviceId();
        // who does it: stamped on the grades it saves (created_by, modified_by)
        if (personId) {
            config.headers["x-person-id"] = String(personId);
        }

        return config;
    },
    (error) => Promise.reject(error),
);

export default courseApi;
