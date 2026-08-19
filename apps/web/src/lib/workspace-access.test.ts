import { describe, expect, it } from "vitest";
import {
  canAccessWorkspacePath,
  getWorkspaceAccessStage,
  workspaceAccessDestination
} from "./workspace-access";

describe("workspace access", () => {
  it("requires the seller profile before every other onboarding step", () => {
    expect(getWorkspaceAccessStage({ hasProfile: false, currentLevel: "aal1", nextLevel: "aal2" }))
      .toBe("profile-required");
    expect(canAccessWorkspacePath("profile-required", "/settings/profile")).toBe(true);
    expect(canAccessWorkspacePath("profile-required", "/settings/security")).toBe(false);
    expect(workspaceAccessDestination("profile-required")).toBe("/settings/profile?onboarding=required");
  });

  it("unlocks the workspace after profile completion without requiring MFA enrollment", () => {
    expect(getWorkspaceAccessStage({ hasProfile: true, currentLevel: "aal1", nextLevel: "aal1" }))
      .toBe("ready");
    expect(canAccessWorkspacePath("ready", "/settings/security")).toBe(true);
    expect(canAccessWorkspacePath("ready", "/orders")).toBe(true);
    expect(workspaceAccessDestination("ready")).toBeNull();
  });

  it("requires a challenge for an enrolled factor at AAL1", () => {
    expect(getWorkspaceAccessStage({ hasProfile: true, currentLevel: "aal1", nextLevel: "aal2" }))
      .toBe("mfa-challenge-required");
    expect(workspaceAccessDestination("mfa-challenge-required")).toBe("/mfa/verify");
  });

  it("keeps the workspace unlocked after an enrolled factor is verified", () => {
    expect(getWorkspaceAccessStage({ hasProfile: true, currentLevel: "aal2", nextLevel: "aal2" }))
      .toBe("ready");
    expect(canAccessWorkspacePath("ready", "/orders/order-1")).toBe(true);
    expect(workspaceAccessDestination("ready")).toBeNull();
  });
});
