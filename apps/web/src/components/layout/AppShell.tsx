import { WorkspaceNavigation } from "./WorkspaceNavigation";
import { WorkspaceTopbar } from "./WorkspaceTopbar";

export function AppShell({ email, children }: Readonly<{ email: string; children: React.ReactNode }>) {
  return (
    <div className="workspace-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <WorkspaceNavigation email={email} />
      <div className="workspace-frame"><WorkspaceTopbar /><main className="workspace-content" id="main-content" tabIndex={-1}>{children}</main></div>
    </div>
  );
}
