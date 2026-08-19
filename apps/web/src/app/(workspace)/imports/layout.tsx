import { ReadyWorkspaceRoute } from "../../../components/layout/WorkspaceRouteGate";
export default function ImportsAccessLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <ReadyWorkspaceRoute>{children}</ReadyWorkspaceRoute>; }
