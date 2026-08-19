import { ReadyWorkspaceRoute } from "../../../components/layout/WorkspaceRouteGate";
export default function ProductsAccessLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <ReadyWorkspaceRoute>{children}</ReadyWorkspaceRoute>; }
