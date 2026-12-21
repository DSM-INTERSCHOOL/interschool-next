import CoreCatalogListPage from "../core-catalogs/CoreCatalogListPage";
import { CORE_CATALOGS } from "../core-catalogs/config";

export default function Page() {
    return <CoreCatalogListPage config={CORE_CATALOGS.programYears} />;
}
