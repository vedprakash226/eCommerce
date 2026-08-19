import { WorkspaceNavigation } from "./WorkspaceNavigation";
import { WorkspaceTopbar } from "./WorkspaceTopbar";
import { WorkspaceAccessProvider } from "./WorkspaceAccessProvider";
import type { WorkspaceAccessStage } from "../../lib/workspace-access";

export function AppShell({ email, stage, children }: Readonly<{ email: string; stage: WorkspaceAccessStage; children: React.ReactNode }>) {
  return (
    <WorkspaceAccessProvider stage={stage}>
      <div className="workspace-shell">
        <a className="skip-link" href="#main-content">Skip to content</a>
        <WorkspaceNavigation email={email} />
        <div className="workspace-frame"><WorkspaceTopbar /><main className="workspace-content" id="main-content" tabIndex={-1}>{children}</main></div>
      </div>
    </WorkspaceAccessProvider>
  );
}
