import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveProfile } from "../../app/(workspace)/actions";
import { ProfileForm } from "./ProfileForm";

const replace = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("../../app/(workspace)/actions", () => ({ saveProfile: vi.fn() }));

afterEach(cleanup);

function completeForm() {
  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ved Prakash" } });
  fireEvent.change(screen.getByLabelText("Business/store name"), { target: { value: "North Star Store" } });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
}

describe("ProfileForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(saveProfile).mockResolvedValue({ ok: true, data: {} });
  });

  it("advances first-time onboarding to MFA setup after a successful save", async () => {
    render(<ProfileForm initialProfile={null} />);
    completeForm();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/settings/security?setup=required"));
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps existing-profile edits on the profile page", async () => {
    render(<ProfileForm initialProfile={{ fullName: "Ved Prakash", businessName: "North Star Store", phoneNumber: null }} />);
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    expect(await screen.findByText("Profile saved.")).toBeVisible();
    expect(replace).not.toHaveBeenCalled();
  });
});
