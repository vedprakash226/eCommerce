import { Injectable, NotFoundException } from "@nestjs/common";
import { productCostSchema, productMappingSchema, productSchema } from "@ecommerce/shared";
import type { AuthenticatedUser } from "../auth/auth.types";
import { calculateProfit, fromMinorUnits, toMinorUnits } from "../analytics/money";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService) {}

  async list(user: AuthenticatedUser, search?: string) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const products = await this.prisma.product.findMany({
      where: { sellerProfileId, ...(search ? { OR: [{ masterSku: { contains: search, mode: "insensitive" } }, { name: { contains: search, mode: "insensitive" } }] } : {}) },
      include: { productCosts: { include: { marketplace: true } }, marketplaceProducts: { include: { marketplace: true } } },
      orderBy: { name: "asc" }, take: 100
    });
    return products.map((product) => ({
      id: product.id, masterSku: product.masterSku, name: product.name,
      costs: product.productCosts.map((cost) => ({ id: cost.id, marketplaceCode: cost.marketplace.code, marketplaceName: cost.marketplace.displayName, amount: cost.amount.toFixed(2), currency: cost.currency, effectiveFrom: cost.effectiveFrom.toISOString() })),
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
    const cost = await this.prisma.productCost.upsert({
      where: { sellerProfileId_productId_marketplaceId: { sellerProfileId, productId, marketplaceId: marketplace.id } },
      update: { amount: data.amount, currency: data.currency, notes: data.notes },
      create: { sellerProfileId, productId, marketplaceId: marketplace.id, amount: data.amount, currency: data.currency, notes: data.notes }
    });
    await this.recalculateOrders(sellerProfileId, productId, marketplace.id);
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
      })
    ]);
    await this.recalculateOrders(sellerProfileId, productId, listing.marketplaceId);
    return updated;
  }

  private async recalculateOrders(sellerProfileId: string, productId: string, marketplaceId: string) {
    const items = await this.prisma.orderItem.findMany({ where: { productId, order: { sellerProfileId, marketplaceId } }, include: { order: true } });
    const cost = await this.prisma.productCost.findUnique({ where: { sellerProfileId_productId_marketplaceId: { sellerProfileId, productId, marketplaceId } } });
    for (const item of items) {
      const itemCost = cost?.currency === item.order.currency
        ? fromMinorUnits(toMinorUnits(cost.amount.toString()) * BigInt(item.quantity))
        : undefined;
      const itemProfit = calculateProfit({
        revenue: fromMinorUnits(toMinorUnits(item.unitPrice.toString()) * BigInt(item.quantity)),
        productCosts: itemCost
      });
      await this.prisma.orderItem.update({
        where: { id: item.id },
        data: { productCost: itemCost ?? null, estimatedProfit: itemProfit.amount, profitIsEstimated: itemProfit.estimated }
      });
      const orderItems = await this.prisma.orderItem.findMany({ where: { orderId: item.orderId }, select: { productCost: true } });
      const costsKnown = orderItems.every((orderItem) => orderItem.productCost !== null);
      const totalCostMinor = orderItems.reduce((sum, orderItem) => sum + (orderItem.productCost ? toMinorUnits(orderItem.productCost.toString()) : 0n), 0n);
      const totalCost = fromMinorUnits(totalCostMinor);
      const orderProfit = calculateProfit({
        revenue: item.order.revenue.toString(),
        marketplaceFees: item.order.marketplaceFeesKnown ? item.order.marketplaceFees.toString() : undefined,
        refunds: item.order.refundsKnown ? item.order.refunds.toString() : undefined,
        returnCosts: item.order.returnCostsKnown ? item.order.returnCosts.toString() : undefined,
        productCosts: costsKnown ? totalCost : undefined
      });
      await this.prisma.order.update({ where: { id: item.orderId }, data: { productCosts: totalCost, estimatedProfit: orderProfit.amount, profitIsEstimated: orderProfit.estimated } });
    }
  }
}
