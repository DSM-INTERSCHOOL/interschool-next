import CatalogListPage from "../catalogs/CatalogListPage";
import { CATALOGS } from "../catalogs/config";

export default function Page() {
    return <CatalogListPage config={CATALOGS.departments} />;
}
