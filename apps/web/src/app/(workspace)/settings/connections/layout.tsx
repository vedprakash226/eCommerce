import { ReadyWorkspaceRoute } from "../../../../components/layout/WorkspaceRouteGate";
export default function ConnectionsAccessLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <ReadyWorkspaceRoute>{children}</ReadyWorkspaceRoute>; }
