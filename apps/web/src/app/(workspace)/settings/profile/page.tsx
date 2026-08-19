import { ProfileForm } from "../../../../components/profile/ProfileForm";
import { PageHeader } from "../../../../components/shared/PageHeader";
import { apiServerFetch } from "../../../../lib/server-api";

type ProfileResponse = { profile: { fullName: string; businessName: string; phoneNumber: string | null } | null };
export default async function ProfileSettingsPage() { const data = await apiServerFetch<ProfileResponse>("/profile"); return <><PageHeader eyebrow={data.profile ? "Workspace" : "Step 1 of 2"} title={data.profile ? "Seller profile" : "Complete your profile"} description={data.profile ? "One seller account represents one business workspace." : "Add your seller and store information to unlock two-factor setup and the rest of your workspace."} /><ProfileForm initialProfile={data.profile} /></>; }
