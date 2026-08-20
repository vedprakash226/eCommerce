import { describe, expect, it } from "vitest";
import { ConnectorRegistryService } from "./connector-registry.service";

describe("ConnectorRegistryService", () => {
  it("routes the first release catalog to Flipkart and Meesho only", () => {
    const flipkart = { marketplace: "FLIPKART" };
    const meesho = { marketplace: "MEESHO" };
    const registry = new ConnectorRegistryService(flipkart as never, meesho as never);

    expect(registry.get("FLIPKART")).toBe(flipkart);
    expect(registry.get("MEESHO")).toBe(meesho);
  });
});
