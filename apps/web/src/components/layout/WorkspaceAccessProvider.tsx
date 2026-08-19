"use client";

import { createContext, useContext } from "react";
import type { WorkspaceAccessStage } from "../../lib/workspace-access";

const WorkspaceAccessContext = createContext<WorkspaceAccessStage | null>(null);

export function WorkspaceAccessProvider({ stage, children }: Readonly<{
  stage: WorkspaceAccessStage;
  children: React.ReactNode;
}>) {
  return <WorkspaceAccessContext.Provider value={stage}>{children}</WorkspaceAccessContext.Provider>;
}

export function useWorkspaceAccess() {
  const stage = useContext(WorkspaceAccessContext);
  if (!stage) throw new Error("WorkspaceAccessProvider is missing");
  return stage;
}
