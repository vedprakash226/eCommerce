import { redirect } from "next/navigation";
import { AppShell } from "../../components/layout/AppShell";
import { requireAuthenticatedUser } from "../../lib/server-api";

export default async function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { user, supabase } = await requireAuthenticatedUser();
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.currentLevel === "aal1" && data.nextLevel === "aal2") redirect("/mfa/verify");
  return <AppShell email={user.email ?? "Seller account"}>{children}</AppShell>;
}
