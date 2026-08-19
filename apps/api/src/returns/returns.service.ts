import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import { returnQuerySchema } from "@ecommerce/shared";
import type { AuthenticatedUser } from "../auth/auth.types";
import { decodeCursor, encodeCursor } from "../common/cursor";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

type ReturnQuery = z.infer<typeof returnQuerySchema>;

@Injectable()
export class ReturnsService {
  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService) {}

  async list(user: AuthenticatedUser, query: ReturnQuery) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const cursor = decodeCursor(query.cursor);
    const baseWhere = {
      sellerProfileId,
      ...(query.marketplace ? { marketplace: { code: query.marketplace } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to ? { returnDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } } : {})
    };
    const where = {
      ...baseWhere,
      ...(cursor ? { OR: [{ returnDate: { lt: new Date(cursor.date) } }, { returnDate: new Date(cursor.date), id: { lt: cursor.id } }] } : {})
    };
    const orderDateFilter = query.from || query.to ? { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } : undefined;
    const [records, count, returnedOrders, orderCount, loss] = await Promise.all([
      this.prisma.return.findMany({ where, take: query.limit + 1, orderBy: [{ returnDate: "desc" }, { id: "desc" }], include: { marketplace: true, order: { select: { externalOrderId: true, currency: true } }, orderItem: { select: { sku: true, title: true } } } }),
      this.prisma.return.count({ where: baseWhere }),
      this.prisma.return.groupBy({
        by: ["orderId"],
        where: {
          sellerProfileId,
          ...(query.marketplace ? { marketplace: { code: query.marketplace } } : {}),
          ...(query.status ? { status: query.status } : {}),
          ...(orderDateFilter ? { order: { orderDate: orderDateFilter } } : {})
        }
      }),
      this.prisma.order.count({ where: {
        sellerProfileId,
        ...(query.marketplace ? { marketplace: { code: query.marketplace } } : {}),
        ...(orderDateFilter ? { orderDate: orderDateFilter } : {})
      } }),
      this.prisma.return.aggregate({ where: baseWhere, _sum: { estimatedLoss: true } })
    ]);
    const hasMore = records.length > query.limit;
    const visible = records.slice(0, query.limit);
    const last = visible.at(-1);
    return {
      summary: { returnCount: count, returnRate: orderCount ? Number(((returnedOrders.length / orderCount) * 100).toFixed(2)) : 0, estimatedLoss: loss._sum.estimatedLoss?.toFixed(2) ?? "0.00", currency: "INR" },
      items: visible.map((item) => ({ id: item.id, externalReturnId: item.externalReturnId, returnDate: item.returnDate.toISOString(), status: item.status, type: item.type, reason: item.reason, quantity: item.quantity, refundAmount: item.refundAmount.toFixed(2), estimatedLoss: item.estimatedLoss.toFixed(2), currency: item.order.currency, marketplace: { code: item.marketplace.code, displayName: item.marketplace.displayName }, orderId: item.orderId, externalOrderId: item.order.externalOrderId, sku: item.orderItem?.sku ?? null, productName: item.orderItem?.title ?? null })),
      page: { hasMore, nextCursor: hasMore && last ? encodeCursor({ date: last.returnDate, id: last.id }) : null }
    };
  }
}
