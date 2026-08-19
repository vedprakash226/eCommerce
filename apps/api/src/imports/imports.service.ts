import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { ImportStatus, Marketplace, MarketplaceConnection } from "@ecommerce/db";
import { importConfirmSchema, importPreviewSchema, requiredOrderCsvHeaders, requiredReturnCsvHeaders, requiredSettlementCsvHeaders, type ImportConfirmInput, type ImportPreviewInput } from "@ecommerce/shared";
import { createHash } from "node:crypto";
import { basename } from "node:path";
import { parse } from "csv-parse/sync";
import type { AuthenticatedUser } from "../auth/auth.types";
import { calculateProfit, fromMinorUnits, reconcileSettlement, toMinorUnits } from "../analytics/money";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";
import type { NormalizedOrder } from "../marketplaces/connectors/connector.types";
import { SyncService } from "../sync/sync.service";

type CsvRow = Record<string, string>;
type NumberedCsvRow = { row: CsvRow; rowNumber: number };
type ImportSource = MarketplaceConnection & { marketplace: Marketplace };

@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService, private readonly sync: SyncService) {}

  preview(input: unknown) {
    const data = importPreviewSchema.parse(input);
    const rows = this.parseRows(data.content);
    const headers = Object.keys(rows[0] ?? {});
    const missingHeaders = this.requiredHeaders(data.importType).filter((header) => !headers.includes(data.mapping?.[header] ?? header));
    return {
      fileHash: this.hash(data.content), headers, totalRows: rows.length, missingHeaders,
      preview: rows.slice(0, 5), valid: rows.length > 0 && rows.length <= 10_000 && missingHeaders.length === 0,
      warnings: rows.length > 10_000 ? ["The import exceeds the 10,000 row limit"] : []
    };
  }

  async confirm(user: AuthenticatedUser, input: unknown) {
    const data = importConfirmSchema.parse(input);
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const preview = this.preview(data);
    if (!preview.valid) throw new BadRequestException({ message: "CSV validation failed", issues: preview.missingHeaders.map((header) => ({ path: "headers", message: `Missing header: ${header}` })) });
    if (data.expectedHash && data.expectedHash !== preview.fileHash) throw new BadRequestException("CSV changed after preview");
    const source = await this.importSource(sellerProfileId, data.marketplaceCode);
    const rows = this.parseRows(data.content);
    const claim = await this.prisma.importJob.createMany({
      data: { sellerProfileId, marketplaceId: source.marketplaceId, dataType: data.importType, fileName: basename(data.fileName), fileHash: preview.fileHash, status: "PROCESSING", totalRows: rows.length, mapping: data.mapping ?? undefined },
      skipDuplicates: true
    });
    const job = await this.prisma.importJob.findUniqueOrThrow({
      where: { sellerProfileId_marketplaceId_dataType_fileHash: { sellerProfileId, marketplaceId: source.marketplaceId, dataType: data.importType, fileHash: preview.fileHash } }
    });
    if (claim.count !== 1) return this.detail(user, job.id);
    let processedRows = 0;
    const errors: Array<{ rowNumber: number; code: string; message: string }> = [];
    if (data.importType === "ORDERS") {
      const groups = new Map<string, NumberedCsvRow[]>();
      for (const [index, row] of rows.entries()) {
        const rowNumber = index + 2;
        try {
          const orderId = this.value(row, data.mapping, "order_id");
          groups.set(orderId, [...(groups.get(orderId) ?? []), { row, rowNumber }]);
        } catch (error) {
          errors.push(this.rowError(rowNumber, error));
        }
      }
      for (const orderRows of groups.values()) {
        try {
          await this.sync.ingestOrder(source, this.orderRows(orderRows, data.mapping));
          processedRows += orderRows.length;
        } catch (error) {
          errors.push(this.rowError(orderRows[0]!.rowNumber, error));
        }
      }
    } else {
      for (const [index, row] of rows.entries()) {
        try {
          await this.processRow(source, data, row, index + 2);
          processedRows += 1;
        } catch (error) {
          errors.push(this.rowError(index + 2, error));
        }
      }
    }
    const status: ImportStatus = errors.length === 0 ? "COMPLETED" : processedRows > 0 ? "PARTIAL" : "FAILED";
    await this.prisma.$transaction([
      this.prisma.importJob.update({ where: { id: job.id }, data: { status, processedRows, failedRows: errors.length, errorSummary: errors.length ? `${errors.length} rows failed validation` : null, completedAt: new Date() } }),
      ...(errors.length ? [this.prisma.importRowError.createMany({ data: errors.map((error) => ({ importJobId: job.id, ...error })) })] : []),
      ...(errors.length ? [this.prisma.notification.upsert({ where: { sellerProfileId_dedupeKey: { sellerProfileId, dedupeKey: `import:${job.id}` } }, update: { message: `${errors.length} import rows failed`, readAt: null }, create: { sellerProfileId, type: "IMPORT_FAILURE", severity: status === "FAILED" ? "CRITICAL" : "WARNING", title: "CSV import needs attention", message: `${errors.length} import rows failed`, href: `/imports/${job.id}`, sourceEntityId: job.id, dedupeKey: `import:${job.id}` } })] : [])
    ]);
    return this.detail(user, job.id);
  }

  async list(user: AuthenticatedUser) {
    return this.prisma.importJob.findMany({
      where: { sellerProfileId: this.context.requireSellerProfileId(user) }, include: { marketplace: true }, orderBy: { createdAt: "desc" }, take: 100
    });
  }

  async detail(user: AuthenticatedUser, id: string) {
    const job = await this.prisma.importJob.findFirst({
      where: { id, sellerProfileId: this.context.requireSellerProfileId(user) }, include: { marketplace: true, errors: { orderBy: { rowNumber: "asc" }, take: 100 } }
    });
    if (!job) throw new NotFoundException("Import job not found");
    return job;
  }

  private async processRow(source: ImportSource, input: ImportConfirmInput, row: CsvRow, rowNumber: number) {
    if (input.importType === "RETURNS") return this.returnRow(source, row, input.mapping, rowNumber);
    return this.settlementRow(source, row, input.mapping, rowNumber);
  }

  private orderRows(rows: NumberedCsvRow[], mapping: Record<string, string> | undefined): NormalizedOrder {
    const first = rows[0]!;
    const orderId = this.value(first.row, mapping, "order_id");
    const items = rows.map(({ row, rowNumber }, index) => {
      const sku = this.value(row, mapping, "sku").trim().toUpperCase();
      const quantity = this.positiveInteger(this.value(row, mapping, "quantity"), "quantity", rowNumber);
      const unitPrice = this.money(this.value(row, mapping, "selling_price"), "selling_price", rowNumber);
      return {
        externalItemId: this.optional(row, mapping, "order_item_id") || `${orderId}:${sku}:${index + 1}`,
        sku,
        title: this.value(row, mapping, "product_name"),
        quantity,
        unitPrice,
        lineTotal: fromMinorUnits(toMinorUnits(unitPrice) * BigInt(quantity))
      };
    });
    const optionalTotal = (key: string) => {
      let known = false;
      let total = 0n;
      for (const { row, rowNumber } of rows) {
        const value = this.optional(row, mapping, key);
        if (!value) continue;
        known = true;
        total += toMinorUnits(this.money(value, key, rowNumber));
      }
      return known ? fromMinorUnits(total) : undefined;
    };
    const currency = this.optional(first.row, mapping, "currency") || "INR";
    if (currency.toUpperCase() !== "INR") throw new Error(`Row ${first.rowNumber}: only INR is supported`);
    return {
      externalOrderId: orderId,
      orderDate: this.date(this.value(first.row, mapping, "order_date"), "order_date", first.rowNumber),
      status: this.orderStatus(this.value(first.row, mapping, "status")),
      currency: "INR",
      revenue: fromMinorUnits(items.reduce((sum, item) => sum + toMinorUnits(item.lineTotal), 0n)),
      marketplaceFees: optionalTotal("marketplace_fees"),
      refunds: optionalTotal("refunds"),
      returnCosts: optionalTotal("return_costs"),
      items
    };
  }

  private async returnRow(source: ImportSource, row: CsvRow, mapping: Record<string, string> | undefined, rowNumber: number) {
    const externalOrderId = this.value(row, mapping, "order_id");
    const order = await this.prisma.order.findUnique({ where: { connectionId_externalOrderId: { connectionId: source.id, externalOrderId } }, include: { items: true } });
    if (!order) throw new Error(`Row ${rowNumber}: order was not found`);
    const sku = this.optional(row, mapping, "sku").toUpperCase();
    const orderItem = sku ? order.items.find((item) => item.sku === sku) : order.items[0];
    const refundAmount = this.optionalMoney(row, mapping, "refund_amount") ?? "0.00";
    const estimatedLoss = this.optionalMoney(row, mapping, "estimated_loss") ?? refundAmount;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.return.upsert({
        where: { connectionId_externalReturnId: { connectionId: source.id, externalReturnId: this.value(row, mapping, "return_id") } },
        update: { status: this.returnStatus(this.value(row, mapping, "status")), reason: this.optional(row, mapping, "reason") || null, refundAmount, estimatedLoss },
        create: { sellerProfileId: source.sellerProfileId, marketplaceId: source.marketplaceId, connectionId: source.id, orderId: order.id, orderItemId: orderItem?.id, externalReturnId: this.value(row, mapping, "return_id"), returnDate: this.date(this.value(row, mapping, "return_date"), "return_date", rowNumber), status: this.returnStatus(this.value(row, mapping, "status")), type: this.value(row, mapping, "type").toUpperCase() === "RTO" ? "RTO" : "CUSTOMER_RETURN", reason: this.optional(row, mapping, "reason") || null, quantity: this.positiveInteger(this.value(row, mapping, "quantity"), "quantity", rowNumber), refundAmount, estimatedLoss }
      });
      const [refunds, items] = await Promise.all([
        transaction.return.aggregate({ where: { orderId: order.id }, _sum: { refundAmount: true } }),
        transaction.orderItem.findMany({ where: { orderId: order.id }, select: { productCost: true } })
      ]);
      const totalRefunds = refunds._sum.refundAmount?.toFixed(2) ?? "0.00";
      const costsKnown = items.every((item) => item.productCost !== null);
      const profit = calculateProfit({
        revenue: order.revenue.toString(),
        marketplaceFees: order.marketplaceFeesKnown ? order.marketplaceFees.toString() : undefined,
        refunds: totalRefunds,
        returnCosts: order.returnCostsKnown ? order.returnCosts.toString() : undefined,
        productCosts: costsKnown ? order.productCosts.toString() : undefined
      });
      const terminalReturn = ["RECEIVED", "REFUNDED"].includes(this.returnStatus(this.value(row, mapping, "status")));
      await transaction.order.update({
        where: { id: order.id },
        data: { ...(terminalReturn ? { status: "RETURNED" } : {}), refunds: totalRefunds, refundsKnown: true, estimatedProfit: profit.amount, profitIsEstimated: profit.estimated }
      });
    });
  }

  private async settlementRow(source: ImportSource, row: CsvRow, mapping: Record<string, string> | undefined, rowNumber: number) {
    const externalSettlementId = this.value(row, mapping, "settlement_id");
    const expected = this.money(this.value(row, mapping, "expected_amount"), "expected_amount", rowNumber);
    const received = this.optionalMoney(row, mapping, "received_amount");
    const reconciliation = reconcileSettlement(expected, received);
    return this.prisma.$transaction(async (transaction) => {
      const settlement = await transaction.settlement.upsert({
        where: { connectionId_externalSettlementId: { connectionId: source.id, externalSettlementId } },
        update: { expectedAmount: expected, receivedAmount: received, fees: this.optionalMoney(row, mapping, "fees") ?? "0.00", difference: reconciliation.difference, status: reconciliation.status },
        create: { sellerProfileId: source.sellerProfileId, marketplaceId: source.marketplaceId, connectionId: source.id, externalSettlementId, settlementDate: this.date(this.value(row, mapping, "settlement_date"), "settlement_date", rowNumber), currency: this.optional(row, mapping, "currency") || "INR", expectedAmount: expected, receivedAmount: received, fees: this.optionalMoney(row, mapping, "fees") ?? "0.00", difference: reconciliation.difference, status: reconciliation.status }
      });
      const externalOrderId = this.optional(row, mapping, "order_id");
      if (externalOrderId) {
        const order = await transaction.order.findUnique({ where: { connectionId_externalOrderId: { connectionId: source.id, externalOrderId } } });
        if (!order) throw new Error(`Row ${rowNumber}: order was not found`);
        const externalLineId = this.optional(row, mapping, "line_id") || `${externalSettlementId}:${externalOrderId}`;
        await transaction.settlementLine.upsert({
          where: { settlementId_externalLineId: { settlementId: settlement.id, externalLineId } },
          update: { orderId: order.id, amount: received ?? expected, type: this.optional(row, mapping, "line_type") || "PAYOUT" },
          create: { settlementId: settlement.id, orderId: order.id, externalLineId, amount: received ?? expected, type: this.optional(row, mapping, "line_type") || "PAYOUT" }
        });
        await transaction.order.update({ where: { id: order.id }, data: { settlementStatus: reconciliation.status } });
      }
      return settlement;
    });
  }

  private parseRows(content: string): CsvRow[] {
    try {
      const rows = parse(content, { bom: true, columns: (headers: string[]) => headers.map((header) => header.trim().toLowerCase()), skip_empty_lines: true, trim: true, max_record_size: 100_000 }) as CsvRow[];
      if (rows.length > 10_000) throw new BadRequestException("CSV exceeds the 10,000 row limit");
      return rows;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException("CSV could not be parsed");
    }
  }

  private async importSource(sellerProfileId: string, code: "MEESHO" | "CSV") {
    const marketplace = await this.prisma.marketplace.findUniqueOrThrow({ where: { code } });
    return this.prisma.marketplaceConnection.upsert({
      where: { sellerProfileId_marketplaceId_externalSellerId: { sellerProfileId, marketplaceId: marketplace.id, externalSellerId: `import:${code}` } },
      update: { status: "CONNECTED" },
      create: { sellerProfileId, marketplaceId: marketplace.id, externalSellerId: `import:${code}`, displayName: marketplace.displayName, status: "CONNECTED", capabilities: marketplace.capabilities },
      include: { marketplace: true }
    });
  }

  private requiredHeaders(type: ImportPreviewInput["importType"]): readonly string[] { return type === "ORDERS" ? requiredOrderCsvHeaders : type === "RETURNS" ? requiredReturnCsvHeaders : requiredSettlementCsvHeaders; }
  private value(row: CsvRow, mapping: Record<string, string> | undefined, key: string) { const value = this.optional(row, mapping, key); if (!value) throw new Error(`${key} is required`); return value; }
  private optional(row: CsvRow, mapping: Record<string, string> | undefined, key: string) { return row[(mapping?.[key] ?? key).toLowerCase()]?.trim() ?? ""; }
  private money(value: string, field: string, row: number) { if (!/^\d{1,12}(\.\d{1,2})?$/.test(value)) throw new Error(`Row ${row}: ${field} is invalid`); return Number(value).toFixed(2); }
  private optionalMoney(row: CsvRow, mapping: Record<string, string> | undefined, key: string) { const value = this.optional(row, mapping, key); return value ? this.money(value, key, 0) : undefined; }
  private positiveInteger(value: string, field: string, row: number) { const parsed = Number(value); if (!Number.isInteger(parsed) || parsed < 1) throw new Error(`Row ${row}: ${field} is invalid`); return parsed; }
  private date(value: string, field: string, row: number) { const date = new Date(value); if (Number.isNaN(date.valueOf())) throw new Error(`Row ${row}: ${field} is invalid`); return date; }
  private orderStatus(value: string): NormalizedOrder["status"] { const normalized = value.trim().toUpperCase(); return ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"].includes(normalized) ? normalized as NormalizedOrder["status"] : "UNKNOWN"; }
  private returnStatus(value: string) { const normalized = value.trim().toUpperCase(); return ["REQUESTED", "APPROVED", "IN_TRANSIT", "RECEIVED", "REFUNDED", "REJECTED"].includes(normalized) ? normalized as "REQUESTED" | "APPROVED" | "IN_TRANSIT" | "RECEIVED" | "REFUNDED" | "REJECTED" : "UNKNOWN"; }
  private hash(value: string) { return createHash("sha256").update(value).digest("hex"); }
  private rowError(rowNumber: number, error: unknown) {
    return { rowNumber, code: "ROW_VALIDATION", message: error instanceof Error ? error.message.slice(0, 240) : "Invalid row" };
  }
}
