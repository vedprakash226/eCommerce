import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MfaSettings } from "./MfaSettings";

const QR_CODE = "data:image/svg+xml;utf-8,<svg xmlns='http://www.w3.org/2000/svg'></svg>";

const mocks = vi.hoisted(() => ({
  challenge: vi.fn(),
  enroll: vi.fn(),
  listFactors: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  unenroll: vi.fn(),
  verify: vi.fn()
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh })
}));

vi.mock("../../lib/supabase/browser", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      mfa: {
        challenge: mocks.challenge,
        enroll: mocks.enroll,
        listFactors: mocks.listFactors,
        unenroll: mocks.unenroll,
        verify: mocks.verify
      }
    }
  })
}));

function factor(
  id: string,
  friendlyName: string,
  status: "verified" | "unverified"
) {
  return {
    id,
    friendly_name: friendlyName,
    factor_type: "totp" as const,
    status,
    created_at: "2026-08-19T00:00:00.000Z",
    updated_at: "2026-08-19T00:00:00.000Z"
  };
}

function factorList(all: ReturnType<typeof factor>[]) {
  return {
    data: {
      all,
      phone: [],
      totp: all.filter((entry) => entry.status === "verified"),
      webauthn: []
    },
    error: null
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.listFactors.mockResolvedValue(factorList([]));
  mocks.unenroll.mockResolvedValue({ data: {}, error: null });
  mocks.challenge.mockResolvedValue({ data: { id: "challenge-id" }, error: null });
  mocks.verify.mockResolvedValue({ data: {}, error: null });
  mocks.enroll.mockResolvedValue({
    data: {
      id: "new-factor",
      type: "totp",
      totp: {
        qr_code: QR_CODE,
        secret: "SAFE-TEST-SECRET",
        uri: "otpauth://totp/Nexus"
      }
    },
    error: null
  });
});

afterEach(cleanup);

describe("MfaSettings enrollment recovery", () => {
  it("removes an abandoned factor before restarting enrollment with the same name", async () => {
    const abandoned = factor("stale-factor", "Nexus authenticator", "unverified");
    mocks.listFactors.mockResolvedValue(factorList([abandoned]));

    render(<MfaSettings />);

    const restart = await screen.findByRole("button", { name: "Restart authenticator setup" });
    fireEvent.click(restart);

    await waitFor(() => {
      expect(mocks.unenroll).toHaveBeenCalledWith({ factorId: "stale-factor" });
      expect(mocks.enroll).toHaveBeenCalledWith({
        factorType: "totp",
        friendlyName: "Nexus authenticator"
      });
    });
    expect(mocks.unenroll.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.enroll.mock.invocationCallOrder[0]
    );
    const qrCode = await screen.findByAltText("Authenticator QR code");
    expect(qrCode).toBeVisible();
    expect(qrCode.tagName).toBe("IMG");
    expect(qrCode).toHaveAttribute("src", QR_CODE);
    expect(qrCode).not.toHaveAttribute("data-nimg");
  });

  it("keeps verified factors and gives an additional authenticator a unique name", async () => {
    const verified = factor("verified-factor", "Nexus authenticator", "verified");
    mocks.listFactors.mockResolvedValue(factorList([verified]));

    render(<MfaSettings />);

    fireEvent.click(await screen.findByRole("button", { name: "Add another authenticator" }));

    await waitFor(() => {
      expect(mocks.enroll).toHaveBeenCalledWith({
        factorType: "totp",
        friendlyName: "Nexus authenticator 2"
      });
    });
    expect(mocks.unenroll).not.toHaveBeenCalled();
  });

  it("uses the first free numbered name when multiple authenticators exist", async () => {
    const verified = [
      factor("factor-1", "Nexus authenticator", "verified"),
      factor("factor-2", "Nexus authenticator 2", "verified")
    ];
    mocks.listFactors.mockResolvedValue(factorList(verified));

    render(<MfaSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Add another authenticator" }));

    await waitFor(() => {
      expect(mocks.enroll).toHaveBeenCalledWith({
        factorType: "totp",
        friendlyName: "Nexus authenticator 3"
      });
    });
  });

  it("does not enroll when an abandoned factor cannot be removed", async () => {
    const abandoned = factor("stale-factor", "Nexus authenticator", "unverified");
    mocks.listFactors.mockResolvedValue(factorList([abandoned]));
    mocks.unenroll.mockResolvedValue({ data: null, error: { message: "provider details" } });

    render(<MfaSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Restart authenticator setup" }));

    expect(
      await screen.findByText("The previous authenticator setup could not be cleared. Try removing it and starting again.")
    ).toBeVisible();
    expect(mocks.enroll).not.toHaveBeenCalled();
    expect(screen.queryByText("provider details")).not.toBeInTheDocument();
  });

  it("does not enroll when factors cannot be checked safely", async () => {
    mocks.listFactors.mockResolvedValue({ data: null, error: { message: "provider details" } });

    render(<MfaSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Set up authenticator" }));

    expect(
      await screen.findByText("Authenticator factors could not be checked. Please try again.")
    ).toBeVisible();
    expect(mocks.enroll).not.toHaveBeenCalled();
    expect(screen.queryByText("provider details")).not.toBeInTheDocument();
  });

  it("does not expose a provider duplicate-name error", async () => {
    mocks.enroll.mockResolvedValue({
      data: null,
      error: {
        message: 'A factor with the friendly name "Nexus authenticator" for this user already exists'
      }
    });

    render(<MfaSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Set up authenticator" }));

    expect(
      await screen.findByText("Authenticator setup could not be started. Please try again.")
    ).toBeVisible();
    expect(screen.queryByText(/A factor with the friendly name/)).not.toBeInTheDocument();
  });

  it("verifies an optional factor and refreshes the account security state", async () => {
    render(<MfaSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Set up authenticator" }));

    const code = await screen.findByLabelText("Verification code");
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify code" }));

    await waitFor(() => {
      expect(mocks.challenge).toHaveBeenCalledWith({ factorId: "new-factor" });
      expect(mocks.verify).toHaveBeenCalledWith({
        factorId: "new-factor",
        challengeId: "challenge-id",
        code: "123456"
      });
      expect(mocks.refresh).toHaveBeenCalledOnce();
      expect(mocks.replace).not.toHaveBeenCalled();
    });
  });
});
