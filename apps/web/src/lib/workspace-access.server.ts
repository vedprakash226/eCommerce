import "server-only";
import { cache } from "react";
import { apiServerFetch, requireAuthenticatedUser } from "./server-api";
import { getWorkspaceAccessStage } from "./workspace-access";

type ProfileResponse = {
  profile: { id: string } | null;
};

export const getCurrentWorkspaceAccess = cache(async () => {
  const { supabase } = await requireAuthenticatedUser();
  const [profile, assurance] = await Promise.all([
    apiServerFetch<ProfileResponse>("/profile"),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  ]);
  if (assurance.error) throw assurance.error;
  return getWorkspaceAccessStage({
    hasProfile: Boolean(profile.profile),
    currentLevel: assurance.data?.currentLevel,
    nextLevel: assurance.data?.nextLevel
  });
});
