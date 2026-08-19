import { ProfileForm } from "../../../../components/profile/ProfileForm";
import { PageHeader } from "../../../../components/shared/PageHeader";
import { apiServerFetch } from "../../../../lib/server-api";

type ProfileResponse = { profile: { fullName: string; businessName: string; phoneNumber: string | null } | null };
export default async function ProfileSettingsPage() { const data = await apiServerFetch<ProfileResponse>("/profile"); return <><PageHeader title="Seller profile" description="One seller account represents one business workspace." /><ProfileForm initialProfile={data.profile} /></>; }
