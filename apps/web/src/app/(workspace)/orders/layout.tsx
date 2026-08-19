import { ReadyWorkspaceRoute } from "../../../components/layout/WorkspaceRouteGate";
export default function OrdersAccessLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <ReadyWorkspaceRoute>{children}</ReadyWorkspaceRoute>; }
