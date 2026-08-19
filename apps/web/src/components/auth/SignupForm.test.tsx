import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignupForm } from "./SignupForm";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
  signUp: vi.fn()
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }) }));
vi.mock("../../lib/env", () => ({ getPublicEnv: () => ({ appUrl: "http://localhost:3000" }) }));
vi.mock("../../lib/supabase/browser", () => ({
  createSupabaseBrowserClient: () => ({ auth: { signUp: mocks.signUp } })
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SignupForm onboarding", () => {
  it("starts an immediate-session signup on the profile page", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: { access_token: "token" } }, error: null });
    render(<SignupForm />);

    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: " Seller@Example.com " } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "safe-password-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/settings/profile"));
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "seller@example.com" }));
  });
});
