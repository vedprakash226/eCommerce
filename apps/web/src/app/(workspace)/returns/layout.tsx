import { ReadyWorkspaceRoute } from "../../../components/layout/WorkspaceRouteGate";
export default function ReturnsAccessLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <ReadyWorkspaceRoute>{children}</ReadyWorkspaceRoute>; }
