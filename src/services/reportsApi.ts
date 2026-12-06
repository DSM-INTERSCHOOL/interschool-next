import axios from "axios";

import { getDeviceId } from "@/lib/deviceId";
import { getOrgConfig } from "@/lib/orgConfig";
import { useAuthStore } from "@/store/useAuthStore";

// reports-api (Java + Jasper): prints the reports (PDF, Excel, CSV). Its
// paths are /schools/{schoolId}/reports/... (NEXT_PUBLIC_API_REPORTS_URL ends
// in /schools: http://localhost:8087/schools); it reads core's datasets
// with the session's token, so it sees what the user may see.
const reportsApi = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_REPORTS_URL,
});

reportsApi.interceptors.request.use(
    (config) => {
        const { token } = useAuthStore.getState();
        const { portalName } = getOrgConfig();
        if (token) config.headers.Authorization = `Bearer ${token}`;
        if (portalName) config.headers["x-url-origin"] = portalName;
        config.headers["x-device-id"] = getDeviceId();
        config.headers["Timezone"] = Intl.DateTimeFormat().resolvedOptions().timeZone;
        return config;
    },
    (error) => Promise.reject(error),
);

export default reportsApi;
