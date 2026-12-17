"use client";

import { getOrgConfig } from "@/lib/orgConfig";
import { useAuthStore } from "@/store/useAuthStore";
import { useEffect, useState, useRef } from "react";
import { removeDuplicateDomainCookies } from "@/services/auth.service";
import { legacyProxyOrigin } from "@/lib/legacyProxy";
import { TENANT_BRIDGE_SCHOOL_ID_COOKIE } from "@/lib/tenantBridge";

const LegacyPage = () => {
    const legacyUrl = useAuthStore((state) => state.legacyUrl) as string;
    const legacyUrlTimestamp = useAuthStore((state) => state.legacyUrlTimestamp) as number;
    const token = useAuthStore((state) => state.token) as string;
    const { portalName, schoolId } = getOrgConfig();
    // A school whose legacy is served under this host (lib/legacyProxy):
    // same-origin path, which middleware.ts proxies to its legacy origin.
    const proxied = !!legacyProxyOrigin(schoolId);
    const legacyBase = proxied ? "" : portalName;
    const completPath = legacyUrl?.startsWith('https://')? legacyUrl : `${legacyBase}${legacyUrl}`;
    if (proxied && typeof document !== "undefined") {
        // the proxy finds the school by this cookie (middleware.ts sets it
        // on tenant paths; also set here for the ?org= entry)
        document.cookie = `${TENANT_BRIDGE_SCHOOL_ID_COOKIE}=${schoolId}; path=/`;
    }

    const [iframeReady, setIframeReady] = useState(false);
    const iframeRef = useRef<HTMLIFrameElement>(null);

    // Usar un timestamp para forzar recarga del iframe incluso si la URL no cambia
    const [iframeKey, setIframeKey] = useState(Date.now());

    useEffect(() => {
        // Resetear el estado del iframe y generar nueva key
        setIframeReady(false);
        setIframeKey(Date.now());

        // Pequeño delay para asegurar que las cookies estén disponibles
        // antes de renderizar el iframe
        const timer = setTimeout(() => {
            setIframeReady(true);
        }, 150);

        return () => clearTimeout(timer);
    }, [legacyUrlTimestamp]); // Ahora escuchamos el timestamp en lugar del completPath

    const handleIframeLoad = () => {
        console.log('Iframe cargado, limpiando cookies duplicadas...');

        // Esperar un momento para que las cookies se establezcan completamente
        setTimeout(() => {
            removeDuplicateDomainCookies();
            console.log('Cookies duplicadas eliminadas');
        }, 200);
    };
    const pathWithToken = `${completPath}?bref=${token}`
    console.log({completPath, legacyUrl, pathWithToken})

    return (
        <>
            <div style={{ width: "100%", height: "100vh" }}>
                {iframeReady ? (
                    <iframe
                        key={iframeKey}
                        ref={iframeRef}
                        src={pathWithToken}
                        title="Legacy"
                        width="100%"
                        height="100%"
                        style={{ border: "none" }}
                        onLoad={handleIframeLoad}
                    />
                ) : (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
                        <span className="loading loading-spinner loading-lg"></span>
                    </div>
                )}
            </div>
        </>
    );
};

export default LegacyPage;
