import { SecurityWorkspaceRoute } from "../../../../components/layout/WorkspaceRouteGate";
export default function SecurityAccessLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <SecurityWorkspaceRoute>{children}</SecurityWorkspaceRoute>; }
