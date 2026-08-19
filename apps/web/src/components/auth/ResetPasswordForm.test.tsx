import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResetPasswordForm } from "./ResetPasswordForm";

const mocks = vi.hoisted(() => ({
  getAuthenticatorAssuranceLevel: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  updateUser: vi.fn()
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh })
}));
vi.mock("../../lib/supabase/browser", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      updateUser: mocks.updateUser,
      mfa: { getAuthenticatorAssuranceLevel: mocks.getAuthenticatorAssuranceLevel }
    }
  })
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.updateUser.mockResolvedValue({ data: {}, error: null });
});
afterEach(cleanup);

describe("ResetPasswordForm optional MFA routing", () => {
  it("opens the workspace after reset when no verified factor is enrolled", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal1" }, error: null
    });
    render(<ResetPasswordForm />);

    fireEvent.change(screen.getByLabelText(/^New password/), { target: { value: "safe-password-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/dashboard"));
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });
});
