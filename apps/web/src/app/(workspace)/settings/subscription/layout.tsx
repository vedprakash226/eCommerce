import { ReadyWorkspaceRoute } from "../../../../components/layout/WorkspaceRouteGate";
export default function SubscriptionAccessLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <ReadyWorkspaceRoute>{children}</ReadyWorkspaceRoute>; }
