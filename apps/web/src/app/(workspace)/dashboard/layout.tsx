import { ReadyWorkspaceRoute } from "../../../components/layout/WorkspaceRouteGate";
export default function DashboardAccessLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <ReadyWorkspaceRoute>{children}</ReadyWorkspaceRoute>; }
