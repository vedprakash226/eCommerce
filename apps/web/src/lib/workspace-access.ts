export type WorkspaceAccessStage =
  | "profile-required"
  | "mfa-enrollment-required"
  | "mfa-challenge-required"
  | "ready";

type AssuranceLevel = string | null | undefined;

export function getWorkspaceAccessStage(input: {
  hasProfile: boolean;
  currentLevel: AssuranceLevel;
  nextLevel: AssuranceLevel;
}): WorkspaceAccessStage {
  if (!input.hasProfile) return "profile-required";
  if (input.currentLevel === "aal2") return "ready";
  if (input.nextLevel === "aal2") return "mfa-challenge-required";
  return "mfa-enrollment-required";
}

export function canAccessWorkspacePath(stage: WorkspaceAccessStage, pathname: string): boolean {
  if (stage === "ready") return true;
  if (stage === "profile-required") return pathname === "/settings/profile";
  if (stage === "mfa-enrollment-required") {
    return pathname === "/settings/profile" || pathname === "/settings/security";
  }
  return false;
}

export function workspaceAccessDestination(stage: WorkspaceAccessStage): string | null {
  if (stage === "profile-required") return "/settings/profile?onboarding=required";
  if (stage === "mfa-enrollment-required") return "/settings/security?setup=required";
  if (stage === "mfa-challenge-required") return "/mfa/verify";
  return null;
}

export function workspaceUnlockReason(stage: WorkspaceAccessStage): string {
  if (stage === "profile-required") return "Complete your profile to unlock this area.";
  if (stage === "mfa-enrollment-required") return "Set up two-factor authentication to unlock this area.";
  return "This area is not available yet.";
}
