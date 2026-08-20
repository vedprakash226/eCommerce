import { describe, expect, it, vi } from "vitest";
import { ProductsService } from "./products.service";

describe("ProductsService cost recalculation", () => {
  it("queues recalculation transactionally instead of running it in the request", async () => {
    const savedCost = { id: "cost-1", amount: { toFixed: () => "125.00" }, effectiveFrom: new Date("2026-08-19T00:00:00.000Z") };
    const transaction = {
      productCost: { upsert: vi.fn().mockResolvedValue(savedCost) },
      productCostRecalculation: { upsert: vi.fn().mockResolvedValue({}) },
      order: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) }
    };
    const prisma = {
      product: { findFirst: vi.fn().mockResolvedValue({ id: "product-1" }) },
      marketplace: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "marketplace-1" }) },
      $transaction: vi.fn((callback: (client: typeof transaction) => unknown) => callback(transaction))
    };
    const context = { requireSellerProfileId: vi.fn().mockReturnValue("seller-1") };
    const service = new ProductsService(prisma as never, context as never);

    await expect(service.setCost({} as never, "product-1", {
      marketplaceCode: "FLIPKART", amount: "125.00", currency: "INR", effectiveFrom: "2026-08-19"
    })).resolves.toMatchObject({ id: "cost-1", amount: "125.00" });

    expect(transaction.productCostRecalculation.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { sellerProfileId_productId_marketplaceId: { sellerProfileId: "seller-1", productId: "product-1", marketplaceId: "marketplace-1" } }
    }));
    expect(transaction.order.updateMany).toHaveBeenCalledOnce();
  });

  it("claims and completes a queued recalculation job", async () => {
    const job = { id: "job-1", sellerProfileId: "seller-1", productId: "product-1", marketplaceId: "marketplace-1", revision: 2, cursorOrderId: null, cursorItemId: null, attempts: 0 };
    const prisma = {
      productCostRecalculation: {
        findFirst: vi.fn().mockResolvedValue(job),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 })
      },
      order: { findFirst: vi.fn().mockResolvedValue(null) },
      productCost: { findMany: vi.fn().mockResolvedValue([]) }
    };
    const service = new ProductsService(prisma as never, {} as never);

    await service.processRecalculationQueue();

    expect(prisma.productCostRecalculation.deleteMany).toHaveBeenCalledWith({
      where: { id: "job-1", revision: 2, lockedAt: expect.any(Date) }
    });
  });

  it("checkpoints a full page so large histories are processed in bounded batches", async () => {
    const job = { id: "job-1", sellerProfileId: "seller-1", productId: "product-1", marketplaceId: "marketplace-1", revision: 2, cursorOrderId: null, cursorItemId: null, attempts: 0 };
    const items = Array.from({ length: 250 }, (_, index) => ({ id: `item-${String(index).padStart(3, "0")}`, quantity: 1, unitPrice: "10.00" }));
    const transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      productCostRecalculation: { findUnique: vi.fn().mockResolvedValue({ revision: 2 }) },
      order: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "order-1", orderDate: new Date(), currency: "INR" }), update: vi.fn() },
      orderItem: { findMany: vi.fn().mockResolvedValue(items), update: vi.fn().mockResolvedValue({}), aggregate: vi.fn() }
    };
    const recalculations = {
      findFirst: vi.fn().mockResolvedValue(job),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn()
    };
    const prisma = {
      productCostRecalculation: recalculations,
      order: { findFirst: vi.fn().mockResolvedValue({ id: "order-1" }) },
      productCost: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn((callback: (client: typeof transaction) => unknown) => callback(transaction))
    };
    const service = new ProductsService(prisma as never, {} as never);

    await service.processRecalculationQueue();

    expect(recalculations.deleteMany).not.toHaveBeenCalled();
    expect(recalculations.updateMany.mock.calls[1]![0]).toMatchObject({
      data: { cursorOrderId: "order-1", cursorItemId: "item-249", lockedAt: null }
    });
    expect(transaction.orderItem.update).toHaveBeenCalledTimes(250);
    expect(transaction.orderItem.aggregate).not.toHaveBeenCalled();
  });

  it("locks the order and aggregates fresh item costs when a page completes", async () => {
    const job = { id: "job-1", sellerProfileId: "seller-1", productId: "product-1", marketplaceId: "marketplace-1", revision: 2, cursorOrderId: null, cursorItemId: null, attempts: 0 };
    const transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      productCostRecalculation: { findUnique: vi.fn().mockResolvedValue({ revision: 2 }) },
      order: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "order-1", orderDate: new Date("2026-08-19"), currency: "INR", revenue: "20.00", marketplaceFeesKnown: true, marketplaceFees: "0.00", refundsKnown: true, refunds: "0.00", returnCostsKnown: true, returnCosts: "0.00" }),
        update: vi.fn().mockResolvedValue({})
      },
      orderItem: {
        findMany: vi.fn().mockResolvedValue([{ id: "item-1", quantity: 1, unitPrice: "20.00" }]),
        update: vi.fn().mockResolvedValue({}),
        aggregate: vi.fn().mockResolvedValue({ _sum: { productCost: { toFixed: () => "5.00" } }, _count: { _all: 1, productCost: 1 } })
      }
    };
    const prisma = {
      productCostRecalculation: { findFirst: vi.fn().mockResolvedValue(job), updateMany: vi.fn().mockResolvedValue({ count: 1 }), deleteMany: vi.fn() },
      order: { findFirst: vi.fn().mockResolvedValue({ id: "order-1" }) },
      productCost: { findMany: vi.fn().mockResolvedValue([{ effectiveFrom: new Date("2026-08-01"), currency: "INR", amount: "5.00" }]) },
      $transaction: vi.fn((callback: (client: typeof transaction) => unknown) => callback(transaction))
    };
    const service = new ProductsService(prisma as never, {} as never);

    await service.processRecalculationQueue();

    expect(transaction.$queryRaw).toHaveBeenCalledTimes(2);
    expect(transaction.orderItem.aggregate).toHaveBeenCalledWith(expect.objectContaining({ where: { orderId: "order-1" } }));
    expect(transaction.order.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ productCosts: "5.00", profitIsEstimated: false }) }));
  });

  it("marks a repeatedly failing job terminal so it cannot starve the queue", async () => {
    const job = { id: "job-1", sellerProfileId: "seller-1", productId: "product-1", marketplaceId: "marketplace-1", revision: 2, cursorOrderId: null, cursorItemId: null, attempts: 4 };
    const recalculations = { findFirst: vi.fn().mockResolvedValue(job), updateMany: vi.fn().mockResolvedValue({ count: 1 }), deleteMany: vi.fn() };
    const prisma = {
      productCostRecalculation: recalculations,
      order: { findFirst: vi.fn().mockRejectedValue(new Error("database failure")) }
    };
    const service = new ProductsService(prisma as never, {} as never);

    await service.processRecalculationQueue();

    expect(recalculations.updateMany.mock.calls[1]![0].data).toMatchObject({ retryAfter: null, failedAt: expect.any(Date), lastError: "Error" });
  });

  it("abandons an old worker revision before it can overwrite newer costs", async () => {
    const job = { id: "job-1", sellerProfileId: "seller-1", productId: "product-1", marketplaceId: "marketplace-1", revision: 2, cursorOrderId: null, cursorItemId: null, attempts: 0 };
    const transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      productCostRecalculation: { findUnique: vi.fn().mockResolvedValue({ revision: 3 }) },
      order: { findUniqueOrThrow: vi.fn() },
      orderItem: { findMany: vi.fn() }
    };
    const recalculations = { findFirst: vi.fn().mockResolvedValue(job), updateMany: vi.fn().mockResolvedValue({ count: 1 }), deleteMany: vi.fn() };
    const prisma = {
      productCostRecalculation: recalculations,
      order: { findFirst: vi.fn().mockResolvedValue({ id: "order-1" }) },
      productCost: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn((callback: (client: typeof transaction) => unknown) => callback(transaction))
    };
    const service = new ProductsService(prisma as never, {} as never);

    await service.processRecalculationQueue();

    expect(transaction.order.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(transaction.orderItem.findMany).not.toHaveBeenCalled();
    expect(recalculations.updateMany).toHaveBeenLastCalledWith({ where: { id: "job-1", lockedAt: expect.any(Date) }, data: { lockedAt: null } });
  });
});
