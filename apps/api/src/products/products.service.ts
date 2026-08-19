import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { productCostSchema, productMappingSchema, productSchema } from "@ecommerce/shared";
import { Interval } from "@nestjs/schedule";
import type { AuthenticatedUser } from "../auth/auth.types";
import { calculateProfit, fromMinorUnits, toMinorUnits } from "../analytics/money";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService) {}

  async list(user: AuthenticatedUser, search?: string) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const products = await this.prisma.product.findMany({
      where: { sellerProfileId, ...(search ? { OR: [{ masterSku: { contains: search, mode: "insensitive" } }, { name: { contains: search, mode: "insensitive" } }] } : {}) },
      include: { productCosts: { include: { marketplace: true }, orderBy: { effectiveFrom: "desc" } }, marketplaceProducts: { include: { marketplace: true } } },
      orderBy: { name: "asc" }, take: 100
    });
    return products.map((product) => ({
      id: product.id, masterSku: product.masterSku, name: product.name,
      costs: product.productCosts.filter((cost, index, costs) => costs.findIndex((candidate) => candidate.marketplaceId === cost.marketplaceId) === index).map((cost) => ({ id: cost.id, marketplaceCode: cost.marketplace.code, marketplaceName: cost.marketplace.displayName, amount: cost.amount.toFixed(2), currency: cost.currency, effectiveFrom: cost.effectiveFrom.toISOString() })),
      listings: product.marketplaceProducts.map((listing) => ({ id: listing.id, sku: listing.sku, title: listing.title, marketplaceCode: listing.marketplace.code }))
    }));
  }

  async create(user: AuthenticatedUser, input: unknown) {
    const data = productSchema.parse(input);
    return this.prisma.product.upsert({
      where: { sellerProfileId_masterSku: { sellerProfileId: this.context.requireSellerProfileId(user), masterSku: data.masterSku } },
      update: { name: data.name }, create: { sellerProfileId: this.context.requireSellerProfileId(user), ...data }
    });
  }

  async setCost(user: AuthenticatedUser, productId: string, input: unknown) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const data = productCostSchema.parse(input);
    const product = await this.prisma.product.findFirst({ where: { id: productId, sellerProfileId } });
    if (!product) throw new NotFoundException("Product not found");
    const marketplace = await this.prisma.marketplace.findUniqueOrThrow({ where: { code: data.marketplaceCode } });
    const effectiveFrom = new Date(`${data.effectiveFrom}T00:00:00.000Z`);
    const cost = await this.prisma.$transaction(async (transaction) => {
      const saved = await transaction.productCost.upsert({
        where: { sellerProfileId_productId_marketplaceId_effectiveFrom: { sellerProfileId, productId, marketplaceId: marketplace.id, effectiveFrom } },
        update: { amount: data.amount, currency: data.currency, notes: data.notes },
        create: { sellerProfileId, productId, marketplaceId: marketplace.id, amount: data.amount, currency: data.currency, effectiveFrom, notes: data.notes }
      });
      await transaction.productCostRecalculation.upsert({
        where: { sellerProfileId_productId_marketplaceId: { sellerProfileId, productId, marketplaceId: marketplace.id } },
        update: { requestedAt: new Date(), cursorOrderId: null, cursorItemId: null, retryAfter: null, failedAt: null, lastError: null, attempts: 0, revision: { increment: 1 } },
        create: { sellerProfileId, productId, marketplaceId: marketplace.id }
      });
      await transaction.order.updateMany({
        where: { sellerProfileId, marketplaceId: marketplace.id, items: { some: { productId } } },
        data: { profitIsEstimated: true }
      });
      return saved;
    });
    return { ...cost, amount: cost.amount.toFixed(2), effectiveFrom: cost.effectiveFrom.toISOString() };
  }

  async mapListing(user: AuthenticatedUser, listingId: string, input: unknown) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const { productId } = productMappingSchema.parse(input);
    const [listing, product] = await Promise.all([
      this.prisma.marketplaceProduct.findFirst({ where: { id: listingId, sellerProfileId } }),
      this.prisma.product.findFirst({ where: { id: productId, sellerProfileId } })
    ]);
    if (!listing || !product) throw new NotFoundException("Listing or product not found");
    const [updated] = await this.prisma.$transaction([
      this.prisma.marketplaceProduct.update({ where: { id: listingId }, data: { productId } }),
      this.prisma.orderItem.updateMany({
        where: { sku: listing.sku, order: { sellerProfileId, connectionId: listing.connectionId } },
        data: { productId, productCost: null, profitIsEstimated: true }
      }),
      this.prisma.order.updateMany({
        where: { sellerProfileId, connectionId: listing.connectionId, items: { some: { sku: listing.sku } } },
        data: { profitIsEstimated: true }
      }),
      this.prisma.productCostRecalculation.upsert({
        where: { sellerProfileId_productId_marketplaceId: { sellerProfileId, productId, marketplaceId: listing.marketplaceId } },
        update: { requestedAt: new Date(), cursorOrderId: null, cursorItemId: null, retryAfter: null, failedAt: null, lastError: null, attempts: 0, revision: { increment: 1 } },
        create: { sellerProfileId, productId, marketplaceId: listing.marketplaceId }
      })
    ]);
    return updated;
  }

  @Interval(2_000)
  async processRecalculationQueue() {
    const staleLock = new Date(Date.now() - 15 * 60 * 1000);
    const now = new Date();
    const job = await this.prisma.productCostRecalculation.findFirst({
      where: {
        failedAt: null,
        AND: [
          { OR: [{ retryAfter: null }, { retryAfter: { lte: now } }] },
          { OR: [{ lockedAt: null }, { lockedAt: { lt: staleLock } }] }
        ]
      },
      orderBy: { requestedAt: "asc" }
    });
    if (!job) return;
    const lockedAt = new Date();
    const claimed = await this.prisma.productCostRecalculation.updateMany({
      where: { id: job.id, revision: job.revision, OR: [{ lockedAt: null }, { lockedAt: { lt: staleLock } }] },
      data: { lockedAt, attempts: { increment: 1 } }
    });
    if (claimed.count !== 1) return;
    try {
      const page = await this.recalculateOrdersPage(job.id, job.revision, job.sellerProfileId, job.productId, job.marketplaceId, job.cursorOrderId, job.cursorItemId);
      if (page.superseded) {
        await this.prisma.productCostRecalculation.updateMany({ where: { id: job.id, lockedAt }, data: { lockedAt: null } });
        return;
      }
      const completed = page.done
        ? await this.prisma.productCostRecalculation.deleteMany({ where: { id: job.id, revision: job.revision, lockedAt } })
        : await this.prisma.productCostRecalculation.updateMany({
          where: { id: job.id, revision: job.revision, lockedAt },
          data: { cursorOrderId: page.nextOrderCursor, cursorItemId: page.nextItemCursor, retryAfter: null, lockedAt: null }
        });
      if (completed.count !== 1) {
        await this.prisma.productCostRecalculation.updateMany({ where: { id: job.id, lockedAt }, data: { lockedAt: null } });
      }
    } catch (error) {
      const attempt = job.attempts + 1;
      const terminal = attempt >= 5;
      const failed = await this.prisma.productCostRecalculation.updateMany({
        where: { id: job.id, revision: job.revision, lockedAt },
        data: {
          lockedAt: null,
          retryAfter: terminal ? null : new Date(Date.now() + Math.min(300, 2 ** attempt * 5) * 1000),
          failedAt: terminal ? new Date() : null,
          lastError: (error instanceof Error ? error.name : "UnknownError").slice(0, 128)
        }
      });
      if (failed.count !== 1) {
        await this.prisma.productCostRecalculation.updateMany({ where: { id: job.id, lockedAt }, data: { lockedAt: null } });
      }
      this.logger.error(JSON.stringify({ event: "product_cost.recalculation_failed", jobId: job.id, error: error instanceof Error ? error.name : "UnknownError" }));
    }
  }

  private async recalculateOrdersPage(jobId: string, revision: number, sellerProfileId: string, productId: string, marketplaceId: string, cursorOrderId: string | null, cursorItemId: string | null) {
    const itemPageSize = 250;
    const orderReference = cursorOrderId && cursorItemId
      ? await this.prisma.order.findFirst({ where: { id: cursorOrderId, sellerProfileId, marketplaceId, items: { some: { productId } } }, select: { id: true } })
      : await this.prisma.order.findFirst({
        where: { sellerProfileId, marketplaceId, items: { some: { productId } }, ...(cursorOrderId ? { id: { gt: cursorOrderId } } : {}) },
        select: { id: true },
        orderBy: { id: "asc" }
      });
    if (!orderReference) return { done: true, superseded: false, nextOrderCursor: cursorOrderId, nextItemCursor: null };
    const costs = await this.prisma.productCost.findMany({
      where: { sellerProfileId, productId, marketplaceId },
      orderBy: { effectiveFrom: "desc" }
    });
    let nextItemCursor: string | null = null;
    let superseded = false;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "product_cost_recalculations" WHERE "id" = ${jobId} FOR UPDATE`;
      const currentJob = await transaction.productCostRecalculation.findUnique({ where: { id: jobId }, select: { revision: true } });
      if (currentJob?.revision !== revision) {
        superseded = true;
        return;
      }
      await transaction.$queryRaw`SELECT "id" FROM "orders" WHERE "id" = ${orderReference.id} FOR UPDATE`;
      const order = await transaction.order.findUniqueOrThrow({ where: { id: orderReference.id } });
      const items = await transaction.orderItem.findMany({
        where: { orderId: order.id, productId, ...(cursorItemId ? { id: { gt: cursorItemId } } : {}) },
        orderBy: { id: "asc" },
        take: itemPageSize
      });
      for (const item of items) {
        const cost = costs.find((candidate) => candidate.effectiveFrom <= order.orderDate);
        const itemCost = cost?.currency === order.currency
          ? fromMinorUnits(toMinorUnits(cost.amount.toString()) * BigInt(item.quantity))
          : undefined;
        const itemProfit = calculateProfit({
          revenue: fromMinorUnits(toMinorUnits(item.unitPrice.toString()) * BigInt(item.quantity)),
          productCosts: itemCost
        });
        await transaction.orderItem.update({
          where: { id: item.id },
          data: { productCost: itemCost ?? null, estimatedProfit: itemProfit.amount, profitIsEstimated: itemProfit.estimated }
        });
      }
      nextItemCursor = items.length === itemPageSize ? items.at(-1)!.id : null;
      if (!nextItemCursor) {
        const aggregate = await transaction.orderItem.aggregate({
          where: { orderId: order.id },
          _sum: { productCost: true },
          _count: { _all: true, productCost: true }
        });
        const costsKnown = aggregate._count._all === aggregate._count.productCost;
        const totalCost = aggregate._sum.productCost?.toFixed(2) ?? "0.00";
        const orderProfit = calculateProfit({
          revenue: order.revenue.toString(),
          marketplaceFees: order.marketplaceFeesKnown ? order.marketplaceFees.toString() : undefined,
          refunds: order.refundsKnown ? order.refunds.toString() : undefined,
          returnCosts: order.returnCostsKnown ? order.returnCosts.toString() : undefined,
          productCosts: costsKnown ? totalCost : undefined
        });
        await transaction.order.update({
          where: { id: order.id },
          data: { productCosts: totalCost, estimatedProfit: orderProfit.amount, profitIsEstimated: orderProfit.estimated }
        });
      }
    }, { timeout: 25_000 });
    return { done: false, superseded, nextOrderCursor: orderReference.id, nextItemCursor };
  }
}
