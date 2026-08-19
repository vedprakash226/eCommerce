import { SubscriptionManager } from "../../../../components/subscription/SubscriptionManager";
import { PageHeader } from "../../../../components/shared/PageHeader";
import { apiServerFetch } from "../../../../lib/server-api";
export default async function SubscriptionPage() { const subscription = await apiServerFetch<Parameters<typeof SubscriptionManager>[0]["subscription"]>("/subscription"); return <><PageHeader title="Subscription" description="Manage your 7-day trial and Nexus billing independently from marketplace money." /><SubscriptionManager subscription={subscription} /></>; }
