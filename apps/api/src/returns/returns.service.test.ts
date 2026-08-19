import { describe, expect, it, vi } from "vitest";
import { ReturnsService } from "./returns.service";

describe("ReturnsService", () => {
  it("calculates return rate from distinct returned orders", async () => {
    const prisma = {
      return: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(3),
        groupBy: vi.fn().mockResolvedValue([{ orderId: "order-1" }, { orderId: "order-2" }]),
        aggregate: vi.fn().mockResolvedValue({ _sum: { estimatedLoss: null } })
      },
      order: { count: vi.fn().mockResolvedValue(4) }
    };
    const context = { requireSellerProfileId: vi.fn().mockReturnValue("seller-1") };
    const service = new ReturnsService(prisma as never, context as never);

    const result = await service.list({} as never, { limit: 20 });

    expect(result.summary).toMatchObject({ returnCount: 3, returnRate: 50 });
  });
});
