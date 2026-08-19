import { Injectable, NotFoundException } from "@nestjs/common";
import type { OrderQuery } from "@ecommerce/shared";
import type { AuthenticatedUser } from "../auth/auth.types";
import { decodeCursor, encodeCursor } from "../common/cursor";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService) {}

  async list(user: AuthenticatedUser, query: OrderQuery) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const cursor = decodeCursor(query.cursor);
    const where = {
      sellerProfileId,
      ...(query.marketplace ? { marketplace: { code: query.marketplace } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to ? { orderDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } } : {}),
      ...(query.search || cursor ? { AND: [
        ...(query.search ? [{ OR: [
          { externalOrderId: { contains: query.search, mode: "insensitive" as const } },
          { items: { some: { sku: { contains: query.search, mode: "insensitive" as const } } } }
        ] }] : []),
        ...(cursor ? [{ OR: [{ orderDate: { lt: new Date(cursor.date) } }, { orderDate: new Date(cursor.date), id: { lt: cursor.id } }] }] : [])
      ] } : {})
    };
    const records = await this.prisma.order.findMany({
      where, take: query.limit + 1, orderBy: [{ orderDate: "desc" }, { id: "desc" }],
      include: { marketplace: { select: { code: true, displayName: true } }, items: { select: { sku: true, quantity: true } } }
    });
    const hasMore = records.length > query.limit;
    const items = records.slice(0, query.limit).map((order) => this.summary(order));
    const last = records[Math.min(query.limit, records.length) - 1];
    return { items, page: { hasMore, nextCursor: hasMore && last ? encodeCursor({ date: last.orderDate, id: last.id }) : null } };
  }

  async detail(user: AuthenticatedUser, id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, sellerProfileId: this.context.requireSellerProfileId(user) },
      include: {
        marketplace: { select: { code: true, displayName: true } },
        items: true,
        returns: { orderBy: { returnDate: "desc" } },
        settlementLines: { include: { settlement: { select: { id: true, status: true, settlementDate: true } } } }
      }
    });
    if (!order) throw new NotFoundException("Order not found");
    return {
      ...this.summary(order),
      items: order.items.map((item) => ({ ...item, unitPrice: item.unitPrice.toFixed(2), marketplaceFees: item.marketplaceFees.toFixed(2), refunds: item.refunds.toFixed(2), returnCosts: item.returnCosts.toFixed(2), productCost: item.productCost?.toFixed(2) ?? null, estimatedProfit: item.estimatedProfit.toFixed(2) })),
      returns: order.returns.map((item) => ({ ...item, returnDate: item.returnDate.toISOString(), refundAmount: item.refundAmount.toFixed(2), estimatedLoss: item.estimatedLoss.toFixed(2) })),
      settlements: order.settlementLines.map((line) => ({ id: line.settlement.id, status: line.settlement.status, settlementDate: line.settlement.settlementDate.toISOString(), lineAmount: line.amount.toFixed(2) }))
    };
  }

  private summary(order: { id: string; externalOrderId: string; orderDate: Date; status: string; currency: string; revenue: { toFixed(digits: number): string }; marketplaceFees: { toFixed(digits: number): string }; refunds: { toFixed(digits: number): string }; returnCosts: { toFixed(digits: number): string }; productCosts: { toFixed(digits: number): string }; estimatedProfit: { toFixed(digits: number): string }; profitIsEstimated: boolean; settlementStatus: string; marketplace: { code: string; displayName: string }; items: Array<{ sku: string; quantity: number }> }) {
    return {
      id: order.id, externalOrderId: order.externalOrderId, orderDate: order.orderDate.toISOString(), status: order.status,
      marketplace: order.marketplace, currency: order.currency, revenue: order.revenue.toFixed(2), marketplaceFees: order.marketplaceFees.toFixed(2),
      refunds: order.refunds.toFixed(2), returnCosts: order.returnCosts.toFixed(2), productCosts: order.productCosts.toFixed(2),
      estimatedProfit: order.estimatedProfit.toFixed(2), profitIsEstimated: order.profitIsEstimated, settlementStatus: order.settlementStatus,
      skus: order.items.map((item) => item.sku), quantity: order.items.reduce((sum, item) => sum + item.quantity, 0)
    };
  }
}
