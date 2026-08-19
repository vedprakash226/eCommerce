import { redirect } from "next/navigation";
import { AppShell } from "../../components/layout/AppShell";
import { getCurrentWorkspaceAccess } from "../../lib/workspace-access.server";
import { workspaceAccessDestination } from "../../lib/workspace-access";
import { requireAuthenticatedUser } from "../../lib/server-api";

export default async function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [{ user }, stage] = await Promise.all([requireAuthenticatedUser(), getCurrentWorkspaceAccess()]);
  if (stage === "mfa-challenge-required") redirect(workspaceAccessDestination(stage)!);
  return <AppShell email={user.email ?? "Seller account"} stage={stage}>{children}</AppShell>;
}
