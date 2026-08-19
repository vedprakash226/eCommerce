import { describe, expect, it, vi } from "vitest";
import { ImportsService } from "./imports.service";

describe("ImportsService preview", () => {
  const service = new ImportsService({} as never, {} as never, {} as never, {} as never);
  it("validates headers and returns a bounded preview", () => {
    const result = service.preview({
      fileName: "orders.csv", marketplaceCode: "CSV", importType: "ORDERS",
      content: "order_id,order_date,status,sku,product_name,quantity,selling_price\nO-1,2026-08-19T00:00:00Z,SHIPPED,S-1,Product,1,499.00"
    });
    expect(result.valid).toBe(true);
    expect(result.totalRows).toBe(1);
    expect(result.fileHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects missing required headers", () => {
    const result = service.preview({ fileName: "orders.csv", marketplaceCode: "MEESHO", importType: "ORDERS", content: "order_id,status\nO-1,SHIPPED" });
    expect(result.valid).toBe(false);
    expect(result.missingHeaders).toContain("sku");
  });

  it("does not echo unrelated CSV columns in the preview", () => {
    const result = service.preview({
      fileName: "orders.csv", marketplaceCode: "CSV", importType: "ORDERS",
      content: "order_id,order_date,status,sku,product_name,quantity,selling_price,buyer_email\nO-1,2026-08-19T00:00:00Z,SHIPPED,S-1,Product,1,499.00,buyer@example.com"
    });

    expect(result.headers).not.toContain("buyer_email");
    expect(result.preview[0]).not.toHaveProperty("buyer_email");
  });

  it("writes one settlement header and distinct fallback lines for a multi-line settlement", async () => {
    const transaction = {
      settlement: { upsert: vi.fn().mockResolvedValue({ id: "settlement-1" }), findFirst: vi.fn() },
      order: {
        findUnique: vi.fn().mockImplementation(({ where }) => Promise.resolve({ id: `db-${where.connectionId_externalOrderId.externalOrderId}` })),
        update: vi.fn().mockResolvedValue({})
      },
      settlementLine: { findMany: vi.fn().mockResolvedValue([]), deleteMany: vi.fn().mockResolvedValue({ count: 0 }), upsert: vi.fn().mockResolvedValue({}) }
    };
    const prisma = { $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) => callback(transaction)) };
    const service = new ImportsService(prisma as never, {} as never, {} as never, {} as never);
    const rows = [
      { rowNumber: 2, row: { settlement_id: "S-1", settlement_date: "2026-08-18", expected_amount: "900.00", received_amount: "875.00", fees: "25.00", order_id: "O-1", line_type: "PAYOUT", line_amount: "900.00" } },
      { rowNumber: 3, row: { settlement_id: "S-1", settlement_date: "2026-08-18", expected_amount: "900.00", received_amount: "875.00", fees: "25.00", line_type: "FEE", line_amount: "-25.00" } }
    ];

    await (service as unknown as { settlementRows(source: unknown, rows: unknown[], mapping?: Record<string, string>): Promise<unknown> }).settlementRows(
      { id: "connection-1", sellerProfileId: "seller-1", marketplaceId: "marketplace-1" }, rows
    );

    expect(transaction.settlement.upsert).toHaveBeenCalledTimes(1);
    expect(transaction.settlementLine.upsert).toHaveBeenCalledTimes(2);
    expect(transaction.settlementLine.upsert.mock.calls.map(([call]) => call.where.settlementId_externalLineId.externalLineId)).toEqual([
      "S-1:O-1:2",
      "S-1:unallocated:3"
    ]);
    expect(transaction.settlementLine.upsert.mock.calls.map(([call]) => call.create.amount)).toEqual(["900.00", "-25.00"]);
    expect(transaction.settlementLine.upsert.mock.calls[1]![0].create.orderId).toBeNull();
    expect(transaction.settlementLine.deleteMany).toHaveBeenCalledWith({
      where: { settlementId: "settlement-1", externalLineId: { notIn: ["S-1:O-1:2", "S-1:unallocated:3"] } }
    });
  });

  it("rejects ambiguous multi-line settlements without line amounts", async () => {
    const transaction = {
      settlement: { upsert: vi.fn().mockResolvedValue({ id: "settlement-1" }) },
      order: { findUnique: vi.fn(), update: vi.fn() },
      settlementLine: { upsert: vi.fn() }
    };
    const prisma = { $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) => callback(transaction)) };
    const service = new ImportsService(prisma as never, {} as never, {} as never, {} as never);
    const rows = [
      { rowNumber: 2, row: { settlement_id: "S-1", settlement_date: "2026-08-18", expected_amount: "900.00", order_id: "O-1" } },
      { rowNumber: 3, row: { settlement_id: "S-1", settlement_date: "2026-08-18", expected_amount: "900.00", order_id: "O-2" } }
    ];

    await expect((service as unknown as { settlementRows(source: unknown, rows: unknown[], mapping?: Record<string, string>): Promise<unknown> }).settlementRows(
      { id: "connection-1", sellerProfileId: "seller-1", marketplaceId: "marketplace-1" }, rows
    )).rejects.toThrow("Row 2: line_amount is required");
    expect(transaction.settlementLine.upsert).not.toHaveBeenCalled();
  });

  it("rejects settlement lines whose signed total disagrees with the header", async () => {
    const prisma = { $transaction: vi.fn() };
    const service = new ImportsService(prisma as never, {} as never, {} as never, {} as never);
    const rows = [
      { rowNumber: 2, row: { settlement_id: "S-1", settlement_date: "2026-08-18", expected_amount: "900.00", received_amount: "875.00", order_id: "O-1", line_amount: "900.00" } },
      { rowNumber: 3, row: { settlement_id: "S-1", settlement_date: "2026-08-18", expected_amount: "900.00", received_amount: "875.00", line_type: "FEE", line_amount: "-20.00" } }
    ];

    await expect((service as unknown as { settlementRows(source: unknown, rows: unknown[], mapping?: Record<string, string>): Promise<unknown> }).settlementRows(
      { id: "connection-1", sellerProfileId: "seller-1", marketplaceId: "marketplace-1" }, rows
    )).rejects.toThrow("line_amount total must equal received_amount");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("removes stale corrected lines and resets prior orders even when a line ID is reused", async () => {
    const transaction = {
      settlement: { upsert: vi.fn().mockResolvedValue({ id: "settlement-1" }), findFirst: vi.fn().mockResolvedValue(null) },
      order: { findUnique: vi.fn().mockResolvedValue({ id: "order-new" }), update: vi.fn().mockResolvedValue({}) },
      settlementLine: {
        findMany: vi.fn().mockResolvedValue([{ orderId: "order-old" }]),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        upsert: vi.fn().mockResolvedValue({})
      }
    };
    const prisma = { $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) => callback(transaction)) };
    const service = new ImportsService(prisma as never, {} as never, {} as never, {} as never);
    const rows = [{ rowNumber: 2, row: { settlement_id: "S-1", settlement_date: "2026-08-18", expected_amount: "875.00", received_amount: "875.00", order_id: "O-new", line_id: "L-new", line_amount: "875.00" } }];

    await (service as unknown as { settlementRows(source: unknown, rows: unknown[], mapping?: Record<string, string>): Promise<unknown> }).settlementRows(
      { id: "connection-1", sellerProfileId: "seller-1", marketplaceId: "marketplace-1" }, rows
    );

    expect(transaction.settlementLine.deleteMany).toHaveBeenCalledWith({
      where: { settlementId: "settlement-1", externalLineId: { notIn: ["L-new"] } }
    });
    expect(transaction.settlementLine.findMany).toHaveBeenCalledWith({ where: { settlementId: "settlement-1" }, select: { orderId: true } });
    expect(transaction.order.update).toHaveBeenCalledWith({ where: { id: "order-old" }, data: { settlementStatus: "UNKNOWN" } });
  });

  it("uses an explicit public projection for import history", async () => {
    const prisma = { importJob: { findMany: vi.fn().mockResolvedValue([]) } };
    const context = { requireSellerProfileId: vi.fn().mockReturnValue("seller-1") };
    const service = new ImportsService(prisma as never, context as never, {} as never, {} as never);

    await service.list({} as never);

    const select = prisma.importJob.findMany.mock.calls[0]![0].select;
    expect(select).not.toHaveProperty("stagedCiphertext");
    expect(select).not.toHaveProperty("stagedIv");
    expect(select).not.toHaveProperty("processingToken");
  });

  it("queues encrypted CSV content without returning the staged payload", async () => {
    const publicJob = { id: "job-1", fileName: "orders.csv", dataType: "ORDERS", status: "PROCESSING", totalRows: 1, processedRows: 0, failedRows: 0, marketplace: { displayName: "CSV" }, errors: [] };
    const prisma = {
      marketplace: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "marketplace-1", displayName: "CSV", capabilities: [] }) },
      marketplaceConnection: { upsert: vi.fn().mockResolvedValue({ id: "connection-1", sellerProfileId: "seller-1", marketplaceId: "marketplace-1", marketplace: { code: "CSV" } }) },
      importJob: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "job-1", status: "PROCESSING" }),
        findFirst: vi.fn().mockResolvedValue(publicJob)
      }
    };
    const context = { requireSellerProfileId: vi.fn().mockReturnValue("seller-1") };
    const vault = { encrypt: vi.fn().mockReturnValue({ ciphertext: "encrypted", iv: "iv", authTag: "tag", keyVersion: 1 }) };
    const service = new ImportsService(prisma as never, context as never, {} as never, vault as never);
    const content = "order_id,order_date,status,sku,product_name,quantity,selling_price\nO-1,2026-08-19,SHIPPED,S-1,Product,1,499.00";

    await expect(service.confirm({} as never, { fileName: "orders.csv", marketplaceCode: "CSV", importType: "ORDERS", content })).resolves.toBe(publicJob);

    const data = prisma.importJob.createMany.mock.calls[0]![0].data;
    expect(data).toMatchObject({ stagedCiphertext: "encrypted", stagedIv: "iv", stagedAuthTag: "tag" });
    expect(data).not.toHaveProperty("stagedContent");
    expect(vault.encrypt).toHaveBeenCalledWith({ content }, expect.any(String));
  });
});
