import { ProductManager } from "../../../components/products/ProductManager";
import { PageHeader } from "../../../components/shared/PageHeader";
import { apiServerFetch } from "../../../lib/server-api";

export default async function ProductsPage() { const products = await apiServerFetch<Parameters<typeof ProductManager>[0]["products"]>("/products"); return <><PageHeader eyebrow="Profit inputs" title="Products and costs" description="Map marketplace SKUs to master products and enter costs. Profit remains visibly estimated wherever inputs are missing." /><ProductManager products={products} /></>; }
