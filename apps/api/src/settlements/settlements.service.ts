import { Injectable, NotFoundException } from "@nestjs/common";
import type { z } from "zod";
import { settlementQuerySchema } from "@ecommerce/shared";
import type { AuthenticatedUser } from "../auth/auth.types";
import { decodeCursor, encodeCursor } from "../common/cursor";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

type SettlementQuery = z.infer<typeof settlementQuerySchema>;

@Injectable()
export class SettlementsService {
  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService) {}

  async list(user: AuthenticatedUser, query: SettlementQuery) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const cursor = decodeCursor(query.cursor);
    const baseWhere = {
      sellerProfileId,
      ...(query.marketplace ? { marketplace: { code: query.marketplace } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to ? { settlementDate: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } } : {})
    };
    const where = {
      ...baseWhere,
      ...(cursor ? { OR: [{ settlementDate: { lt: new Date(cursor.date) } }, { settlementDate: new Date(cursor.date), id: { lt: cursor.id } }] } : {})
    };
    const [records, totals] = await Promise.all([
      this.prisma.settlement.findMany({ where, take: query.limit + 1, orderBy: [{ settlementDate: "desc" }, { id: "desc" }], include: { marketplace: true } }),
      this.prisma.settlement.aggregate({ where: baseWhere, _sum: { expectedAmount: true, receivedAmount: true, fees: true, difference: true } })
    ]);
    const hasMore = records.length > query.limit;
    const visible = records.slice(0, query.limit);
    const last = visible.at(-1);
    return {
      summary: { expectedAmount: totals._sum.expectedAmount?.toFixed(2) ?? "0.00", receivedAmount: totals._sum.receivedAmount?.toFixed(2) ?? "0.00", fees: totals._sum.fees?.toFixed(2) ?? "0.00", difference: totals._sum.difference?.toFixed(2) ?? "0.00", currency: "INR" },
      items: visible.map((item) => this.dto(item)),
      page: { hasMore, nextCursor: hasMore && last ? encodeCursor({ date: last.settlementDate, id: last.id }) : null }
    };
  }

  async detail(user: AuthenticatedUser, id: string) {
    const settlement = await this.prisma.settlement.findFirst({
      where: { id, sellerProfileId: this.context.requireSellerProfileId(user) },
      include: { marketplace: true, lines: { include: { order: { select: { id: true, externalOrderId: true } } } } }
    });
    if (!settlement) throw new NotFoundException("Settlement not found");
    return { ...this.dto(settlement), lines: settlement.lines.map((line) => ({ ...line, amount: line.amount.toFixed(2) })) };
  }

  private dto(item: { id: string; externalSettlementId: string; settlementDate: Date; periodStart: Date | null; periodEnd: Date | null; currency: string; expectedAmount: { toFixed(digits: number): string }; receivedAmount: { toFixed(digits: number): string } | null; fees: { toFixed(digits: number): string }; difference: { toFixed(digits: number): string }; status: string; marketplace: { code: string; displayName: string } }) {
    return { id: item.id, externalSettlementId: item.externalSettlementId, settlementDate: item.settlementDate.toISOString(), periodStart: item.periodStart?.toISOString() ?? null, periodEnd: item.periodEnd?.toISOString() ?? null, currency: item.currency, expectedAmount: item.expectedAmount.toFixed(2), receivedAmount: item.receivedAmount?.toFixed(2) ?? null, fees: item.fees.toFixed(2), difference: item.difference.toFixed(2), status: item.status, marketplace: { code: item.marketplace.code, displayName: item.marketplace.displayName } };
  }
}
