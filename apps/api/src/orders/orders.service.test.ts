import { NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { OrdersService } from "./orders.service";

describe("OrdersService tenant isolation", () => {
  it("combines the resource ID with the authenticated seller workspace", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const service = new OrdersService({ order: { findFirst } } as never, { requireSellerProfileId: () => "seller-1" } as never);

    await expect(service.detail({} as never, "order-from-another-tenant")).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "order-from-another-tenant", sellerProfileId: "seller-1" } }));
  });
});
