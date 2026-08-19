import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsNavigation } from "./SettingsNavigation";
import { WorkspaceAccessProvider } from "./WorkspaceAccessProvider";
import { WorkspaceNavigation } from "./WorkspaceNavigation";

vi.mock("next/navigation", () => ({ usePathname: () => "/settings/profile", useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));

afterEach(cleanup);

describe("onboarding navigation", () => {
  it("keeps only Profile reachable before profile completion", () => {
    render(<WorkspaceAccessProvider stage="profile-required"><WorkspaceNavigation email="seller@example.com" /></WorkspaceAccessProvider>);

    expect(screen.getByRole("link", { name: /^Overview/ })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("link", { name: /^Overview/ })).not.toHaveAttribute("href");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings/profile");
  });

  it("unlocks Profile and Security during MFA enrollment", () => {
    render(<WorkspaceAccessProvider stage="mfa-enrollment-required"><SettingsNavigation /></WorkspaceAccessProvider>);

    expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("href", "/settings/profile");
    expect(screen.getByRole("link", { name: "Security" })).toHaveAttribute("href", "/settings/security");
    expect(screen.getByRole("link", { name: /^Connections/ })).toHaveAttribute("aria-disabled", "true");
  });

  it("restores operational links when onboarding is complete", () => {
    render(<WorkspaceAccessProvider stage="ready"><WorkspaceNavigation email="seller@example.com" /></WorkspaceAccessProvider>);
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute("href", "/orders");
  });
});
