import { redirect } from "next/navigation";
import { canAccessWorkspacePath, workspaceAccessDestination } from "../../lib/workspace-access";
import { getCurrentWorkspaceAccess } from "../../lib/workspace-access.server";

async function gate(pathname: string, children: React.ReactNode) {
  const stage = await getCurrentWorkspaceAccess();
  if (!canAccessWorkspacePath(stage, pathname)) {
    const destination = workspaceAccessDestination(stage);
    if (destination) redirect(destination);
  }
  return children;
}

export function ReadyWorkspaceRoute({ children }: Readonly<{ children: React.ReactNode }>) {
  return gate("/dashboard", children);
}

export function SecurityWorkspaceRoute({ children }: Readonly<{ children: React.ReactNode }>) {
  return gate("/settings/security", children);
}
