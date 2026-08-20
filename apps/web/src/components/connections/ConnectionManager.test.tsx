import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectionManager } from "./ConnectionManager";

vi.mock("../../app/(workspace)/actions", () => ({
  connectMeesho: vi.fn(),
  disconnectConnection: vi.fn(),
  startFlipkartAuthorization: vi.fn(),
  syncConnection: vi.fn()
}));

afterEach(cleanup);

describe("ConnectionManager first-release marketplaces", () => {
  it("shows only Flipkart and Meesho apps and allows both connections to sync", () => {
    render(<ConnectionManager connections={[
      { id: "fk-1", displayName: "Flipkart seller", status: "CONNECTED", capabilities: ["ORDERS"], lastSuccessfulSyncAt: null, marketplace: { code: "FLIPKART", displayName: "Flipkart" } },
      { id: "ms-1", displayName: "Meesho seller", status: "CONNECTED", capabilities: ["ORDERS"], lastSuccessfulSyncAt: null, marketplace: { code: "MEESHO", displayName: "Meesho" } }
    ]} />);

    expect(screen.getByRole("heading", { name: "Flipkart" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Meesho" })).toBeInTheDocument();
    expect(screen.queryByText(/Amazon/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/CSV/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Sync now" })).toHaveLength(2);
  });
});
