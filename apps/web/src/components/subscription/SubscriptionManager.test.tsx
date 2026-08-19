import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SubscriptionManager } from "./SubscriptionManager";

vi.mock("../../app/(workspace)/actions", () => ({ startSubscription: vi.fn(), cancelSubscription: vi.fn() }));

const subscription = {
  plan: "TRIAL",
  status: "TRIALING",
  trialEndsAt: "2026-08-26T00:00:00.000Z",
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false
};

afterEach(cleanup);

describe("SubscriptionManager pricing", () => {
  it("shows exact provider prices before enabling checkout", () => {
    render(<SubscriptionManager subscription={{
      ...subscription,
      planCatalog: {
        monthly: { amount: "499.00", currency: "INR" },
        annual: { amount: "4999.00", currency: "INR" }
      }
    }} />);

    expect(screen.getByText(/499\.00/)).toBeVisible();
    expect(screen.getByText(/4,999\.00/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Choose monthly" })).toBeEnabled();
  });

  it("fails closed when provider prices cannot be verified", () => {
    render(<SubscriptionManager subscription={{ ...subscription, planCatalog: null }} />);

    expect(screen.getAllByRole("button", { name: "Checkout unavailable" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Checkout unavailable" })[0]).toBeDisabled();
  });
});
