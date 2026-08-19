import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import type { ImportStatus, Marketplace, MarketplaceConnection } from "@ecommerce/db";
import { importConfirmSchema, importPreviewSchema, requiredOrderCsvHeaders, requiredReturnCsvHeaders, requiredSettlementCsvHeaders, type ImportPreviewInput } from "@ecommerce/shared";
import { createHash, randomUUID } from "node:crypto";
import { basename } from "node:path";
import { parse } from "csv-parse/sync";
import type { AuthenticatedUser } from "../auth/auth.types";
import { calculateProfit, fromMinorUnits, reconcileSettlement, toMinorUnits } from "../analytics/money";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";
import type { NormalizedOrder } from "../marketplaces/connectors/connector.types";
import { CredentialVaultService } from "../marketplaces/credential-vault.service";
import { SyncService } from "../sync/sync.service";

type CsvRow = Record<string, string>;
type NumberedCsvRow = { row: CsvRow; rowNumber: number };
type ImportSource = MarketplaceConnection & { marketplace: Marketplace };

@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);
  private processing = false;

  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService, private readonly sync: SyncService, private readonly vault: CredentialVaultService) {}

  preview(input: unknown) {
    const data = importPreviewSchema.parse(input);
    const rows = this.parseRows(data.content);
    const headers = Object.keys(rows[0] ?? {});
    const missingHeaders = this.requiredHeaders(data.importType).filter((header) => !headers.includes(data.mapping?.[header] ?? header));
    const previewHeaders = this.previewHeaders(data.importType, headers, data.mapping);
    return {
      fileHash: this.hash(data.content), headers: previewHeaders, totalRows: rows.length, missingHeaders,
      preview: rows.slice(0, 5).map((row) => Object.fromEntries(previewHeaders.map((header) => [header, row[header] ?? ""]))), valid: rows.length > 0 && rows.length <= 10_000 && missingHeaders.length === 0,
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
    const importJobId = randomUUID();
    const staged = this.vault.encrypt({ content: data.content }, importJobId);
    const claim = await this.prisma.importJob.createMany({
      data: { id: importJobId, sellerProfileId, marketplaceId: source.marketplaceId, dataType: data.importType, fileName: basename(data.fileName), fileHash: preview.fileHash, status: "PROCESSING", totalRows: rows.length, mapping: data.mapping ?? undefined, stagedCiphertext: staged.ciphertext, stagedIv: staged.iv, stagedAuthTag: staged.authTag, stagedKeyVersion: staged.keyVersion },
      skipDuplicates: true
    });
    const job = await this.prisma.importJob.findUniqueOrThrow({
      where: { sellerProfileId_marketplaceId_dataType_fileHash: { sellerProfileId, marketplaceId: source.marketplaceId, dataType: data.importType, fileHash: preview.fileHash } }
    });
    if (claim.count !== 1 && ["FAILED", "PARTIAL"].includes(job.status)) {
      const retryStaged = this.vault.encrypt({ content: data.content }, job.id);
      await this.prisma.$transaction([
        this.prisma.importRowError.deleteMany({ where: { importJobId: job.id } }),
        this.prisma.importJob.update({
          where: { id: job.id },
          data: { status: "PROCESSING", processedRows: 0, failedRows: 0, errorSummary: null, completedAt: null, stagedCiphertext: retryStaged.ciphertext, stagedIv: retryStaged.iv, stagedAuthTag: retryStaged.authTag, stagedKeyVersion: retryStaged.keyVersion, lockedAt: null, processingToken: null, mapping: data.mapping ?? undefined }
        })
      ]);
    }
    return this.detail(user, job.id);
  }

  @Interval(2_000)
  async processQueuedImport() {
    if (this.processing) return;
    this.processing = true;
    try {
      const staleLock = new Date(Date.now() - 5 * 60 * 1000);
      const job = await this.prisma.importJob.findFirst({
        where: { status: "PROCESSING", OR: [{ lockedAt: null }, { lockedAt: { lt: staleLock } }] },
        orderBy: { createdAt: "asc" }
      });
      if (!job) return;
      const token = randomUUID();
      const claimed = await this.prisma.importJob.updateMany({
        where: { id: job.id, status: "PROCESSING", OR: [{ lockedAt: null }, { lockedAt: { lt: staleLock } }] },
        data: { lockedAt: new Date(), processingToken: token, attempts: { increment: 1 } }
      });
      if (claimed.count === 1) await this.processClaimedImport(job.id, token);
    } finally {
      this.processing = false;
    }
  }

  private async processClaimedImport(jobId: string, token: string) {
    const job = await this.prisma.importJob.findUniqueOrThrow({ where: { id: jobId }, include: { marketplace: true } });
    try {
      if (!job.stagedCiphertext || !job.stagedIv || !job.stagedAuthTag || !job.stagedKeyVersion || (job.marketplace.code !== "MEESHO" && job.marketplace.code !== "CSV")) {
        throw new Error("The staged import is unavailable");
      }
      const content = this.vault.decrypt({ ciphertext: job.stagedCiphertext, iv: job.stagedIv, authTag: job.stagedAuthTag, keyVersion: job.stagedKeyVersion }, job.id).content;
      if (!content) throw new Error("The staged import is unavailable");
      const source = await this.importSource(job.sellerProfileId, job.marketplace.code);
      await this.processRows(job.id, token, source, job.dataType, this.parseRows(content), this.mapping(job.mapping));
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 240) : "Import processing failed";
      await this.prisma.importJob.updateMany({
        where: { id: jobId, processingToken: token, status: "PROCESSING" },
        data: { status: "FAILED", failedRows: job.totalRows, errorSummary: "Import processing failed. Upload the file again to retry.", completedAt: new Date(), stagedCiphertext: null, stagedIv: null, stagedAuthTag: null, stagedKeyVersion: null, lockedAt: null, processingToken: null }
      });
      this.logger.error(JSON.stringify({ event: "import.failed", jobId, message }));
    }
  }

  private async processRows(jobId: string, token: string, source: ImportSource, dataType: string, rows: CsvRow[], mapping: Record<string, string> | undefined) {
    let processedRows = 0;
    const errors: Array<{ rowNumber: number; code: string; message: string }> = [];
    if (dataType === "ORDERS") {
      const groups = new Map<string, NumberedCsvRow[]>();
      for (const [index, row] of rows.entries()) {
        const rowNumber = index + 2;
        try {
          const orderId = this.value(row, mapping, "order_id");
          groups.set(orderId, [...(groups.get(orderId) ?? []), { row, rowNumber }]);
        } catch (error) {
          errors.push(this.rowError(rowNumber, error));
        }
      }
      for (const orderRows of groups.values()) {
        try {
          await this.sync.ingestOrder(source, this.orderRows(orderRows, mapping));
          processedRows += orderRows.length;
        } catch (error) {
          errors.push(...orderRows.map(({ rowNumber }) => this.rowError(rowNumber, error)));
        }
        if ((processedRows + errors.length) % 25 === 0) await this.heartbeat(jobId, token);
      }
    } else if (dataType === "SETTLEMENTS") {
      const groups = new Map<string, NumberedCsvRow[]>();
      for (const [index, row] of rows.entries()) {
        const rowNumber = index + 2;
        try {
          const settlementId = this.value(row, mapping, "settlement_id");
          groups.set(settlementId, [...(groups.get(settlementId) ?? []), { row, rowNumber }]);
        } catch (error) {
          errors.push(this.rowError(rowNumber, error));
        }
      }
      for (const settlementRows of groups.values()) {
        try {
          await this.settlementRows(source, settlementRows, mapping);
          processedRows += settlementRows.length;
        } catch (error) {
          errors.push(...settlementRows.map(({ rowNumber }) => this.rowError(rowNumber, error)));
        }
        if ((processedRows + errors.length) % 25 === 0) await this.heartbeat(jobId, token);
      }
    } else {
      for (const [index, row] of rows.entries()) {
        try {
          await this.returnRow(source, row, mapping, index + 2);
          processedRows += 1;
        } catch (error) {
          errors.push(this.rowError(index + 2, error));
        }
        if ((index + 1) % 25 === 0) await this.heartbeat(jobId, token);
      }
    }
    const status: ImportStatus = errors.length === 0 ? "COMPLETED" : processedRows > 0 ? "PARTIAL" : "FAILED";
    const preferences = await this.prisma.sellerProfile.findUnique({ where: { id: source.sellerProfileId }, select: { notifyImportFailures: true } });
    await this.prisma.$transaction(async (transaction) => {
      const finalized = await transaction.importJob.updateMany({
        where: { id: jobId, status: "PROCESSING", processingToken: token },
        data: { status, processedRows, failedRows: errors.length, errorSummary: errors.length ? `${errors.length} rows failed validation` : null, completedAt: new Date(), stagedCiphertext: null, stagedIv: null, stagedAuthTag: null, stagedKeyVersion: null, lockedAt: null, processingToken: null }
      });
      if (finalized.count !== 1) throw new Error("Import processing lease was lost");
      if (errors.length) {
        await transaction.importRowError.createMany({ data: errors.map((error) => ({ importJobId: jobId, ...error })) });
        if (preferences?.notifyImportFailures !== false) {
          await transaction.notification.upsert({
            where: { sellerProfileId_dedupeKey: { sellerProfileId: source.sellerProfileId, dedupeKey: `import:${jobId}` } },
            update: { message: `${errors.length} import rows failed`, readAt: null },
            create: { sellerProfileId: source.sellerProfileId, type: "IMPORT_FAILURE", severity: status === "FAILED" ? "CRITICAL" : "WARNING", title: "CSV import needs attention", message: `${errors.length} import rows failed`, href: `/imports/${jobId}`, sourceEntityId: jobId, dedupeKey: `import:${jobId}` }
          });
        }
      }
    });
    this.logger.log(JSON.stringify({ event: "import.completed", jobId, status, processedRows, failedRows: errors.length }));
  }

  private async heartbeat(jobId: string, token: string) {
    const renewed = await this.prisma.importJob.updateMany({ where: { id: jobId, status: "PROCESSING", processingToken: token }, data: { lockedAt: new Date() } });
    if (renewed.count !== 1) throw new Error("Import processing lease was lost");
  }

  async list(user: AuthenticatedUser) {
    return this.prisma.importJob.findMany({
      where: { sellerProfileId: this.context.requireSellerProfileId(user) },
      select: { id: true, fileName: true, dataType: true, status: true, totalRows: true, processedRows: true, failedRows: true, errorSummary: true, completedAt: true, createdAt: true, marketplace: true },
      orderBy: { createdAt: "desc" }, take: 100
    });
  }

  async detail(user: AuthenticatedUser, id: string) {
    const job = await this.prisma.importJob.findFirst({
      where: { id, sellerProfileId: this.context.requireSellerProfileId(user) },
      select: { id: true, fileName: true, dataType: true, status: true, totalRows: true, processedRows: true, failedRows: true, errorSummary: true, completedAt: true, createdAt: true, marketplace: true, errors: { orderBy: { rowNumber: "asc" }, take: 100 } }
    });
    if (!job) throw new NotFoundException("Import job not found");
    return job;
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
        update: { status: this.returnStatus(this.value(row, mapping, "status")), reason: this.safeReason(row, mapping), refundAmount, estimatedLoss },
        create: { sellerProfileId: source.sellerProfileId, marketplaceId: source.marketplaceId, connectionId: source.id, orderId: order.id, orderItemId: orderItem?.id, externalReturnId: this.value(row, mapping, "return_id"), returnDate: this.date(this.value(row, mapping, "return_date"), "return_date", rowNumber), status: this.returnStatus(this.value(row, mapping, "status")), type: this.value(row, mapping, "type").toUpperCase() === "RTO" ? "RTO" : "CUSTOMER_RETURN", reason: this.safeReason(row, mapping), quantity: this.positiveInteger(this.value(row, mapping, "quantity"), "quantity", rowNumber), refundAmount, estimatedLoss }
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

  private async settlementRows(source: ImportSource, rows: NumberedCsvRow[], mapping: Record<string, string> | undefined) {
    const first = rows[0]!;
    const externalSettlementId = this.value(first.row, mapping, "settlement_id");
    const expected = this.money(this.value(first.row, mapping, "expected_amount"), "expected_amount", first.rowNumber);
    const received = this.optionalMoney(first.row, mapping, "received_amount");
    const fees = this.optionalMoney(first.row, mapping, "fees") ?? "0.00";
    const settlementDate = this.date(this.value(first.row, mapping, "settlement_date"), "settlement_date", first.rowNumber);
    const currency = (this.optional(first.row, mapping, "currency") || "INR").toUpperCase();
    for (const { row, rowNumber } of rows.slice(1)) {
      const header = {
        expected: this.money(this.value(row, mapping, "expected_amount"), "expected_amount", rowNumber),
        received: this.optionalMoney(row, mapping, "received_amount"),
        fees: this.optionalMoney(row, mapping, "fees") ?? "0.00",
        settlementDate: this.date(this.value(row, mapping, "settlement_date"), "settlement_date", rowNumber),
        currency: (this.optional(row, mapping, "currency") || "INR").toUpperCase()
      };
      if (header.expected !== expected || header.received !== received || header.fees !== fees || header.settlementDate.valueOf() !== settlementDate.valueOf() || header.currency !== currency) {
        throw new Error(`Row ${rowNumber}: settlement header values do not match ${externalSettlementId}`);
      }
    }
    const targetAmount = received ?? expected;
    const lineEntries = rows.flatMap(({ row, rowNumber }) => {
      const externalOrderId = this.optional(row, mapping, "order_id");
      const externalLineId = this.optional(row, mapping, "line_id");
      const type = this.optional(row, mapping, "line_type");
      const rawLineAmount = this.optional(row, mapping, "line_amount");
      const hasLineDetail = Boolean(externalOrderId || externalLineId || type || rawLineAmount);
      if (rows.length > 1 && !rawLineAmount) {
        throw new Error(`Row ${rowNumber}: line_amount is required for multi-line settlements`);
      }
      if (!hasLineDetail) return [];
      return [{
        rowNumber,
        externalOrderId,
        externalLineId: externalLineId || `${externalSettlementId}:${externalOrderId || "unallocated"}:${rowNumber}`,
        type: type || "PAYOUT",
        amount: rawLineAmount ? this.signedMoney(rawLineAmount, "line_amount", rowNumber) : targetAmount
      }];
    });
    if (lineEntries.length > 0) {
      const lineTotal = lineEntries.reduce((sum, line) => sum + toMinorUnits(line.amount), 0n);
      if (lineTotal !== toMinorUnits(targetAmount)) {
        throw new Error(`Row ${first.rowNumber}: line_amount total must equal ${received ? "received_amount" : "expected_amount"}`);
      }
    }
    const reconciliation = reconcileSettlement(expected, received);
    return this.prisma.$transaction(async (transaction) => {
      const settlement = await transaction.settlement.upsert({
        where: { connectionId_externalSettlementId: { connectionId: source.id, externalSettlementId } },
        update: { settlementDate, currency, expectedAmount: expected, receivedAmount: received, fees, difference: reconciliation.difference, status: reconciliation.status },
        create: { sellerProfileId: source.sellerProfileId, marketplaceId: source.marketplaceId, connectionId: source.id, externalSettlementId, settlementDate, currency, expectedAmount: expected, receivedAmount: received, fees, difference: reconciliation.difference, status: reconciliation.status }
      });
      const currentLineIds = lineEntries.map((line) => line.externalLineId);
      const priorLines = await transaction.settlementLine.findMany({
        where: { settlementId: settlement.id },
        select: { orderId: true }
      });
      await transaction.settlementLine.deleteMany({
        where: { settlementId: settlement.id, ...(currentLineIds.length ? { externalLineId: { notIn: currentLineIds } } : {}) }
      });
      const currentOrderIds = new Set<string>();
      for (const line of lineEntries) {
        const order = line.externalOrderId
          ? await transaction.order.findUnique({ where: { connectionId_externalOrderId: { connectionId: source.id, externalOrderId: line.externalOrderId } } })
          : null;
        if (line.externalOrderId && !order) throw new Error(`Row ${line.rowNumber}: order was not found`);
        if (order) currentOrderIds.add(order.id);
        await transaction.settlementLine.upsert({
          where: { settlementId_externalLineId: { settlementId: settlement.id, externalLineId: line.externalLineId } },
          update: { orderId: order?.id ?? null, amount: line.amount, type: line.type },
          create: { settlementId: settlement.id, orderId: order?.id ?? null, externalLineId: line.externalLineId, amount: line.amount, type: line.type }
        });
        if (order) await transaction.order.update({ where: { id: order.id }, data: { settlementStatus: reconciliation.status } });
      }
      for (const orderId of new Set(priorLines.map((line) => line.orderId).filter((value): value is string => Boolean(value)))) {
        if (currentOrderIds.has(orderId)) continue;
        const remainingSettlement = await transaction.settlement.findFirst({
          where: { lines: { some: { orderId } } },
          orderBy: { settlementDate: "desc" },
          select: { status: true }
        });
        await transaction.order.update({ where: { id: orderId }, data: { settlementStatus: remainingSettlement?.status ?? "UNKNOWN" } });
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

  private mapping(value: unknown): Record<string, string> | undefined {
    if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
    const entries = Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string");
    return entries.length ? Object.fromEntries(entries) : undefined;
  }

  private previewHeaders(type: ImportPreviewInput["importType"], headers: string[], mapping: Record<string, string> | undefined) {
    const optional = type === "ORDERS"
      ? ["order_item_id", "currency", "marketplace_fees", "refunds", "return_costs"]
      : type === "RETURNS"
        ? ["sku", "refund_amount", "estimated_loss"]
        : ["received_amount", "fees", "currency", "order_id", "line_id", "line_type", "line_amount"];
    const allowed = [...this.requiredHeaders(type), ...optional].map((header) => (mapping?.[header] ?? header).toLowerCase());
    return headers.filter((header) => allowed.includes(header));
  }

  private requiredHeaders(type: ImportPreviewInput["importType"]): readonly string[] { return type === "ORDERS" ? requiredOrderCsvHeaders : type === "RETURNS" ? requiredReturnCsvHeaders : requiredSettlementCsvHeaders; }
  private value(row: CsvRow, mapping: Record<string, string> | undefined, key: string) { const value = this.optional(row, mapping, key); if (!value) throw new Error(`${key} is required`); return value; }
  private optional(row: CsvRow, mapping: Record<string, string> | undefined, key: string) { return row[(mapping?.[key] ?? key).toLowerCase()]?.trim() ?? ""; }
  private safeReason(row: CsvRow, mapping: Record<string, string> | undefined) {
    const value = Array.from(this.optional(row, mapping, "reason"), (character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? " " : character;
    }).join("").slice(0, 240);
    return value || null;
  }
  private money(value: string, field: string, row: number) { if (!/^\d{1,12}(\.\d{1,2})?$/.test(value)) throw new Error(`Row ${row}: ${field} is invalid`); return Number(value).toFixed(2); }
  private signedMoney(value: string, field: string, row: number) { if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(value)) throw new Error(`Row ${row}: ${field} is invalid`); return Number(value).toFixed(2); }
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
