import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Cron, Interval } from "@nestjs/schedule";
import type { AuthenticatedUser } from "../auth/auth.types";
import { calculateProfit, fromMinorUnits, toMinorUnits } from "../analytics/money";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";
import { ConnectorError } from "../marketplaces/connectors/connector.error";
import type { NormalizedOrder } from "../marketplaces/connectors/connector.types";
import { ConnectorRegistryService } from "../marketplaces/connector-registry.service";
import { CredentialVaultService } from "../marketplaces/credential-vault.service";

@Injectable()
export class SyncService {
  private processing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly context: SellerContextService,
    private readonly registry: ConnectorRegistryService,
    private readonly vault: CredentialVaultService
  ) {}

  async enqueue(user: AuthenticatedUser, connectionId: string) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const connection = await this.prisma.marketplaceConnection.findFirst({
      where: { id: connectionId, sellerProfileId },
      include: { marketplace: true, credential: true }
    });
    if (!connection) throw new NotFoundException("Marketplace connection not found");
    if (connection.status === "DISCONNECTED") throw new BadRequestException("Reconnect this marketplace before syncing");
    if ((connection.marketplace.code !== "FLIPKART" && connection.marketplace.code !== "MEESHO") || !connection.credential) {
      throw new BadRequestException("This marketplace does not support API synchronization");
    }
    return this.enqueueConnection(connectionId);
  }

  async enqueueConnection(connectionId: string) {
    const existing = await this.prisma.syncJob.findFirst({ where: { connectionId, dataType: "ORDERS", status: { in: ["PENDING", "RUNNING"] } } });
    if (existing) return existing;
    await this.prisma.syncJob.createMany({ data: { connectionId, dataType: "ORDERS" }, skipDuplicates: true });
    return this.prisma.syncJob.findFirstOrThrow({
      where: { connectionId, dataType: "ORDERS", status: { in: ["PENDING", "RUNNING"] } },
      orderBy: { createdAt: "desc" }
    });
  }

  @Interval(5_000)
  async processQueuedJob() {
    if (this.processing) return;
    this.processing = true;
    try {
      const staleLock = new Date(Date.now() - 15 * 60 * 1000);
      await this.prisma.syncJob.updateMany({
        where: { status: "RUNNING", lockedAt: { lt: staleLock } },
        data: { status: "PENDING", lockedAt: null, scheduledAt: new Date(), errorCode: "STALE_LOCK", errorMessage: "Recovered an interrupted synchronization job" }
      });
      const job = await this.prisma.syncJob.findFirst({ where: { status: "PENDING", scheduledAt: { lte: new Date() } }, orderBy: { scheduledAt: "asc" } });
      if (!job) return;
      const claimed = await this.prisma.syncJob.updateMany({ where: { id: job.id, status: "PENDING" }, data: { status: "RUNNING", lockedAt: new Date(), attempts: { increment: 1 } } });
      if (claimed.count === 1) await this.run(job.id);
    } finally {
      this.processing = false;
    }
  }

  @Cron("0 */15 * * * *")
  async scheduleDueConnections() {
    const due = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const connections = await this.prisma.marketplaceConnection.findMany({
      where: {
        status: { in: ["CONNECTED", "SYNC_FAILED"] },
        marketplace: { code: { in: ["FLIPKART", "MEESHO"] } },
        credential: { isNot: null },
        OR: [{ lastSuccessfulSyncAt: null }, { lastSuccessfulSyncAt: { lt: due } }]
      },
      select: { id: true }
    });
    for (const connection of connections) await this.enqueueConnection(connection.id);
  }

  private async run(jobId: string) {
    const job = await this.prisma.syncJob.findUniqueOrThrow({
      where: { id: jobId },
      include: { connection: { include: { marketplace: true, credential: true } } }
    });
    const connection = job.connection;
    await this.prisma.syncState.upsert({
      where: { connectionId_dataType: { connectionId: connection.id, dataType: "ORDERS" } },
      update: { status: "RUNNING", lastStartedAt: new Date(), errorCode: null, errorMessage: null },
      create: { connectionId: connection.id, dataType: "ORDERS", status: "RUNNING", lastStartedAt: new Date() }
    });

    try {
      if (!connection.credential) throw new ConnectorError("NOT_CONFIGURED", "Marketplace credentials are unavailable");
      const credentials = this.vault.decrypt(connection.credential, connection.id);
      const state = await this.prisma.syncState.findUnique({ where: { connectionId_dataType: { connectionId: connection.id, dataType: "ORDERS" } } });
      let cursor = state?.cursor ?? undefined;
      for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
        const page = await this.registry.get(connection.marketplace.code).syncOrders(credentials, cursor);
        for (const order of page.records) await this.ingestOrder(connection, order);
        cursor = page.nextCursor;
        await this.prisma.syncState.update({
          where: { connectionId_dataType: { connectionId: connection.id, dataType: "ORDERS" } },
          data: { cursor: cursor ?? null }
        });
        if (!page.hasMore) break;
        if (pageNumber === 99) throw new ConnectorError("VALIDATION", "Marketplace pagination exceeded the safety limit");
      }
      const now = new Date();
      await this.prisma.$transaction([
        this.prisma.syncState.update({ where: { connectionId_dataType: { connectionId: connection.id, dataType: "ORDERS" } }, data: { status: "SUCCEEDED", cursor: cursor ?? null, lastSucceededAt: now, consecutiveFailures: 0, retryAfter: null, errorCode: null, errorMessage: null } }),
        this.prisma.syncJob.update({ where: { id: jobId }, data: { status: "COMPLETED", completedAt: now, errorCode: null, errorMessage: null } }),
        this.prisma.marketplaceConnection.update({ where: { id: connection.id }, data: { status: "CONNECTED", lastSuccessfulSyncAt: now, lastErrorCode: null, lastErrorMessage: null } }),
        this.prisma.notification.deleteMany({ where: { sellerProfileId: connection.sellerProfileId, dedupeKey: `sync:${connection.id}:ORDERS` } })
      ]);
    } catch (error) {
      await this.handleFailure(job, error);
    }
  }

  async ingestOrder(connection: { id: string; sellerProfileId: string; marketplaceId: string }, order: NormalizedOrder) {
    await this.prisma.$transaction(async (transaction) => {
      const itemInputs = [];
      let totalProductCost = 0n;
      let hasMissingProductCost = false;
      for (const item of order.items) {
        const product = await transaction.product.upsert({
          where: { sellerProfileId_masterSku: { sellerProfileId: connection.sellerProfileId, masterSku: item.sku } },
          update: { name: item.title },
          create: { sellerProfileId: connection.sellerProfileId, masterSku: item.sku, name: item.title }
        });
        const listing = await transaction.marketplaceProduct.upsert({
          where: { connectionId_sku: { connectionId: connection.id, sku: item.sku } },
          update: { title: item.title },
          create: { sellerProfileId: connection.sellerProfileId, marketplaceId: connection.marketplaceId, connectionId: connection.id, productId: product.id, sku: item.sku, title: item.title }
        });
        const mappedProductId = listing.productId ?? product.id;
        const cost = await transaction.productCost.findFirst({
          where: { sellerProfileId: connection.sellerProfileId, productId: mappedProductId, marketplaceId: connection.marketplaceId, effectiveFrom: { lte: order.orderDate } },
          orderBy: { effectiveFrom: "desc" }
        });
        const productCost = cost?.currency === order.currency
          ? fromMinorUnits(toMinorUnits(cost.amount.toString()) * BigInt(item.quantity))
          : undefined;
        if (productCost) totalProductCost += toMinorUnits(productCost); else hasMissingProductCost = true;
        const lineRevenue = item.lineTotal ?? fromMinorUnits(toMinorUnits(item.unitPrice) * BigInt(item.quantity));
        const profit = calculateProfit({ revenue: lineRevenue, productCosts: productCost });
        itemInputs.push({
          externalItemId: item.externalItemId, productId: mappedProductId, sku: item.sku, title: item.title, quantity: item.quantity,
          unitPrice: item.unitPrice, productCost: productCost ?? null, estimatedProfit: profit.amount, profitIsEstimated: profit.estimated
        });
      }
      const profit = calculateProfit({
        revenue: order.revenue,
        marketplaceFees: order.marketplaceFees,
        refunds: order.refunds,
        returnCosts: order.returnCosts,
        productCosts: hasMissingProductCost ? undefined : fromMinorUnits(totalProductCost)
      });
      const data = {
        sellerProfileId: connection.sellerProfileId, marketplaceId: connection.marketplaceId, orderDate: order.orderDate,
        status: order.status, currency: order.currency, revenue: order.revenue, marketplaceFees: order.marketplaceFees ?? "0",
        marketplaceFeesKnown: order.marketplaceFees !== undefined,
        refunds: order.refunds ?? "0", refundsKnown: order.refunds !== undefined,
        returnCosts: order.returnCosts ?? "0", returnCostsKnown: order.returnCosts !== undefined,
        productCosts: fromMinorUnits(totalProductCost),
        estimatedProfit: profit.amount, profitIsEstimated: profit.estimated
      };
      const savedOrder = await transaction.order.upsert({
        where: { connectionId_externalOrderId: { connectionId: connection.id, externalOrderId: order.externalOrderId } },
        update: data,
        create: { ...data, connectionId: connection.id, externalOrderId: order.externalOrderId }
      });
      for (const item of itemInputs) {
        await transaction.orderItem.upsert({
          where: { orderId_externalItemId: { orderId: savedOrder.id, externalItemId: item.externalItemId } },
          update: item,
          create: { orderId: savedOrder.id, ...item }
        });
      }
      if (order.itemsComplete !== false) {
        await transaction.orderItem.deleteMany({
          where: { orderId: savedOrder.id, externalItemId: { notIn: itemInputs.map((item) => item.externalItemId) } }
        });
      }
    });
  }

  private async handleFailure(job: { id: string; attempts: number; connectionId: string; connection: { id: string; sellerProfileId: string } }, error: unknown) {
    const connectorError = error instanceof ConnectorError ? error : new ConnectorError("UNAVAILABLE", "Marketplace sync failed", true);
    const shouldRetry = connectorError.retryable && job.attempts < 5;
    const retryAt = new Date(Date.now() + Math.min(60, 2 ** job.attempts) * 60_000);
    const connectionStatus = connectorError.code === "AUTHORIZATION" ? "REAUTH_REQUIRED" : "SYNC_FAILED";
    const preferences = await this.prisma.sellerProfile.findUnique({ where: { id: job.connection.sellerProfileId }, select: { notifySyncFailures: true } });
    await this.prisma.$transaction(async (transaction) => {
      await transaction.syncJob.update({ where: { id: job.id }, data: { status: shouldRetry ? "PENDING" : "FAILED", scheduledAt: shouldRetry ? retryAt : undefined, completedAt: shouldRetry ? null : new Date(), errorCode: connectorError.code, errorMessage: connectorError.message } });
      await transaction.syncState.upsert({ where: { connectionId_dataType: { connectionId: job.connectionId, dataType: "ORDERS" } }, update: { status: "FAILED", lastFailedAt: new Date(), consecutiveFailures: { increment: 1 }, retryAfter: shouldRetry ? retryAt : null, errorCode: connectorError.code, errorMessage: connectorError.message }, create: { connectionId: job.connectionId, dataType: "ORDERS", status: "FAILED", lastFailedAt: new Date(), consecutiveFailures: 1, retryAfter: shouldRetry ? retryAt : null, errorCode: connectorError.code, errorMessage: connectorError.message } });
      await transaction.marketplaceConnection.update({ where: { id: job.connectionId }, data: { status: connectionStatus, lastErrorCode: connectorError.code, lastErrorMessage: connectorError.message } });
      if (preferences?.notifySyncFailures !== false) {
        await transaction.notification.upsert({ where: { sellerProfileId_dedupeKey: { sellerProfileId: job.connection.sellerProfileId, dedupeKey: `sync:${job.connectionId}:ORDERS` } }, update: { message: connectorError.message, readAt: null }, create: { sellerProfileId: job.connection.sellerProfileId, type: connectorError.code === "AUTHORIZATION" ? "CONNECTION_EXPIRED" : "SYNC_FAILURE", severity: "WARNING", title: "Marketplace sync needs attention", message: connectorError.message, href: "/settings/connections", sourceEntityId: job.connectionId, dedupeKey: `sync:${job.connectionId}:ORDERS` } });
      }
    });
  }
}
