import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./LoginForm";

const mocks = vi.hoisted(() => ({
  getAuthenticatorAssuranceLevel: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  signInWithPassword: vi.fn()
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh })
}));
vi.mock("../../lib/supabase/browser", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      mfa: { getAuthenticatorAssuranceLevel: mocks.getAuthenticatorAssuranceLevel }
    }
  })
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.signInWithPassword.mockResolvedValue({ data: {}, error: null });
});
afterEach(cleanup);

function logIn() {
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "seller@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "safe-password-123" } });
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
}

describe("LoginForm optional MFA routing", () => {
  it("opens the workspace when no verified factor is enrolled", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal1" }, error: null
    });
    render(<LoginForm />);
    logIn();

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/dashboard"));
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("challenges an AAL1 session when a verified factor is enrolled", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal2" }, error: null
    });
    render(<LoginForm />);
    logIn();

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/mfa/verify"));
  });
});
