import { ConnectionManager } from "../../../../components/connections/ConnectionManager";
import { PageHeader } from "../../../../components/shared/PageHeader";
import { apiServerFetch } from "../../../../lib/server-api";
export default async function ConnectionsPage() { const connections = await apiServerFetch<Parameters<typeof ConnectionManager>[0]["connections"]>("/marketplace-connections"); return <><PageHeader title="Marketplace connections" description="Connect read-only APIs or report import sources. Marketplace credentials stay encrypted and are never shown after authorization." /><ConnectionManager connections={connections} /></>; }
