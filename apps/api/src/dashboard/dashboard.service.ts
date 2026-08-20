import { Injectable, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

type TrendRow = { day: Date; revenue: { toFixed(digits: number): string }; profit: { toFixed(digits: number): string }; orders: bigint };

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService) {}

  async overview(user: AuthenticatedUser, days = 30) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const [profile, orderCount, orderTotals, returnedOrders, connections, notifications, recentOrders, mismatches, trend] = await Promise.all([
      this.prisma.sellerProfile.findUnique({ where: { id: sellerProfileId }, select: { notifySettlementMismatch: true } }),
      this.prisma.order.count({ where: { sellerProfileId, orderDate: { gte: from } } }),
      this.prisma.order.aggregate({ where: { sellerProfileId, orderDate: { gte: from } }, _sum: { revenue: true, estimatedProfit: true } }),
      this.prisma.return.groupBy({ by: ["orderId"], where: { sellerProfileId, order: { orderDate: { gte: from } } } }),
      this.prisma.marketplaceConnection.findMany({ where: { sellerProfileId, marketplace: { code: { in: ["FLIPKART", "MEESHO"] } } }, include: { marketplace: true }, orderBy: { createdAt: "asc" } }),
      this.prisma.notification.findMany({ where: { sellerProfileId, readAt: null }, orderBy: { createdAt: "desc" }, take: 10 }),
      this.prisma.order.findMany({ where: { sellerProfileId, marketplace: { code: { in: ["FLIPKART", "MEESHO"] } } }, include: { marketplace: true }, orderBy: [{ orderDate: "desc" }, { id: "desc" }], take: 5 }),
      this.prisma.settlement.findMany({ where: { sellerProfileId, status: "MISMATCH", marketplace: { code: { in: ["FLIPKART", "MEESHO"] } } }, include: { marketplace: true }, orderBy: { settlementDate: "desc" }, take: 5 }),
      this.prisma.$queryRaw<TrendRow[]>`
        SELECT date_trunc('day', "order_date") AS "day",
               COALESCE(SUM("revenue"), 0) AS "revenue",
               COALESCE(SUM("estimated_profit"), 0) AS "profit",
               COUNT(*) AS "orders"
        FROM "orders"
        WHERE "seller_profile_id" = ${sellerProfileId} AND "order_date" >= ${from}
        GROUP BY date_trunc('day', "order_date")
        ORDER BY "day" ASC
      `
    ]);
    const settlementAttention = mismatches.map((item) => ({
      id: `settlement:${item.id}`, type: "SETTLEMENT_MISMATCH", severity: "WARNING", title: "Settlement mismatch",
      message: `${item.marketplace.displayName} settlement differs by ₹${item.difference.abs().toFixed(2)}`,
      href: `/settlements/${item.id}`, createdAt: item.settlementDate.toISOString()
    }));
    return {
      periodDays: days,
      kpis: { revenue: orderTotals._sum.revenue?.toFixed(2) ?? "0.00", totalOrders: orderCount, estimatedProfit: orderTotals._sum.estimatedProfit?.toFixed(2) ?? "0.00", returnRate: orderCount ? Number(((returnedOrders.length / orderCount) * 100).toFixed(2)) : 0, currency: "INR" },
      trend: trend.map((row) => ({ date: row.day.toISOString(), revenue: row.revenue.toFixed(2), profit: row.profit.toFixed(2), orders: Number(row.orders) })),
      connections: connections.map((item) => ({ id: item.id, marketplaceCode: item.marketplace.code, marketplaceName: item.marketplace.displayName, displayName: item.displayName, status: item.status, lastSuccessfulSyncAt: item.lastSuccessfulSyncAt?.toISOString() ?? null })),
      attention: [...notifications.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })), ...(profile?.notifySettlementMismatch === false ? [] : settlementAttention)].slice(0, 10),
      recentOrders: recentOrders.map((item) => ({ id: item.id, externalOrderId: item.externalOrderId, marketplaceCode: item.marketplace.code, marketplaceName: item.marketplace.displayName, orderDate: item.orderDate.toISOString(), status: item.status, revenue: item.revenue.toFixed(2), estimatedProfit: item.estimatedProfit.toFixed(2), currency: item.currency }))
    };
  }

  async notifications(user: AuthenticatedUser) {
    return this.prisma.notification.findMany({ where: { sellerProfileId: this.context.requireSellerProfileId(user) }, orderBy: { createdAt: "desc" }, take: 100 });
  }

  async markRead(user: AuthenticatedUser, id: string) {
    const notification = await this.prisma.notification.findFirst({ where: { id, sellerProfileId: this.context.requireSellerProfileId(user) } });
    if (!notification) throw new NotFoundException("Notification not found");
    return this.prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
  }
}
