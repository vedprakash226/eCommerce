import { NotificationPreferencesForm } from "../../../../components/profile/NotificationPreferencesForm";
import { PageHeader } from "../../../../components/shared/PageHeader";
import { apiServerFetch } from "../../../../lib/server-api";
export default async function NotificationSettingsPage() { const initial = await apiServerFetch<Parameters<typeof NotificationPreferencesForm>[0]["initial"]>("/profile/notification-preferences"); return <><PageHeader title="Notifications" description="Choose which operational failures appear in Needs Attention. Email delivery can be added after the MVP." /><NotificationPreferencesForm initial={initial} /></>; }
