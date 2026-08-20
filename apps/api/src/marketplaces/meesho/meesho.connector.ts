import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ConnectorError } from "../connectors/connector.error";
import type { ConnectorCredentials, MarketplaceConnector, NormalizedOrder, SyncPage } from "../connectors/connector.types";

type MeeshoOrderItem = {
  itemId?: string;
  sku?: string;
  title?: string;
  quantity?: number;
  unitPrice?: string;
  lineTotal?: string;
};
type MeeshoOrder = {
  orderId?: string;
  orderDate?: string;
  status?: string;
  currency?: string;
  revenue?: string;
  items?: MeeshoOrderItem[];
};
type MeeshoPage = { orders?: MeeshoOrder[]; nextCursor?: string; hasMore?: boolean };

@Injectable()
export class MeeshoConnector implements MarketplaceConnector {
  readonly marketplace = "MEESHO" as const;
  readonly capabilities = ["ORDERS"] as const;

  constructor(private readonly config: ConfigService) {}

  async validateConnection(credentials: ConnectorCredentials) {
    await this.request(credentials, undefined, 1);
    return { status: "CONNECTED" as const, externalSellerId: credentials.sellerId };
  }

  async syncOrders(credentials: ConnectorCredentials, cursor?: string): Promise<SyncPage<NormalizedOrder>> {
    const page = await this.request(credentials, cursor, 100);
    return {
      records: (page.orders ?? []).map(normalizeMeeshoOrder),
      nextCursor: page.nextCursor,
      hasMore: Boolean(page.hasMore && page.nextCursor)
    };
  }

  private async request(credentials: ConnectorCredentials, cursor: string | undefined, limit: number): Promise<MeeshoPage> {
    const baseUrl = this.config.get<string>("MEESHO_API_BASE_URL");
    const ordersPath = this.config.get<string>("MEESHO_API_ORDERS_PATH");
    if (!baseUrl || !ordersPath) throw new ConnectorError("NOT_CONFIGURED", "Meesho partner API is not configured");
    if (!credentials.accessToken || !credentials.sellerId) throw new ConnectorError("AUTHORIZATION", "Meesho API credentials are incomplete");
    const provider = new URL(baseUrl);
    const url = new URL(ordersPath, provider);
    if (provider.protocol !== "https:" || url.origin !== provider.origin) {
      throw new ConnectorError("NOT_CONFIGURED", "Meesho partner API configuration is unsafe");
    }
    url.searchParams.set("sellerId", credentials.sellerId);
    url.searchParams.set("limit", String(limit));
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${credentials.accessToken}`, accept: "application/json" },
      signal: AbortSignal.timeout(15_000)
    });
    if (response.status === 401 || response.status === 403) throw new ConnectorError("AUTHORIZATION", "Meesho authorization has expired");
    if (response.status === 429) throw new ConnectorError("RATE_LIMIT", "Meesho rate limit reached", true);
    if (response.status >= 500) throw new ConnectorError("UNAVAILABLE", "Meesho service is unavailable", true);
    if (!response.ok) throw new ConnectorError("VALIDATION", "Meesho rejected the synchronization request");
    return await response.json() as MeeshoPage;
  }
}

export function normalizeMeeshoOrder(order: MeeshoOrder): NormalizedOrder {
  if (!order.orderId || !order.orderDate || !order.items?.length) {
    throw new ConnectorError("VALIDATION", "Meesho returned an order with missing required fields");
  }
  const orderDate = new Date(order.orderDate);
  if (Number.isNaN(orderDate.getTime())) throw new ConnectorError("VALIDATION", "Meesho returned an invalid order date");
  const items = order.items.map((item) => {
    if (!item.itemId || !item.sku || !item.title || !item.quantity || item.quantity < 1 || !isMoney(item.unitPrice)) {
      throw new ConnectorError("VALIDATION", "Meesho returned an invalid order item");
    }
    if (item.lineTotal !== undefined && !isMoney(item.lineTotal)) throw new ConnectorError("VALIDATION", "Meesho returned an invalid line total");
    return { externalItemId: item.itemId, sku: item.sku, title: item.title, quantity: item.quantity, unitPrice: item.unitPrice, lineTotal: item.lineTotal };
  });
  const revenue = order.revenue ?? sumMoney(items.map((item) => item.lineTotal ?? multiplyMoney(item.unitPrice, item.quantity)));
  if (!isMoney(revenue)) throw new ConnectorError("VALIDATION", "Meesho returned an invalid order total");
  if (order.currency && order.currency !== "INR") throw new ConnectorError("VALIDATION", "Meesho returned an unsupported currency");
  return {
    externalOrderId: order.orderId,
    orderDate,
    status: meeshoStatus(order.status),
    currency: "INR",
    revenue,
    items,
    itemsComplete: true
  };
}

function isMoney(value: string | undefined): value is string { return Boolean(value && /^\d{1,12}(?:\.\d{1,2})?$/.test(value)); }
function moneyToMinor(value: string) { const [whole, fraction = ""] = value.split("."); return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0")); }
function minorToMoney(value: bigint) { return `${value / 100n}.${(value % 100n).toString().padStart(2, "0")}`; }
function multiplyMoney(value: string, quantity: number) { return minorToMoney(moneyToMinor(value) * BigInt(quantity)); }
function sumMoney(values: string[]) { return minorToMoney(values.reduce((sum, value) => sum + moneyToMinor(value), 0n)); }
function meeshoStatus(status?: string): NormalizedOrder["status"] {
  const value = status?.toUpperCase();
  if (["PENDING", "ON_HOLD"].includes(value ?? "")) return "PENDING";
  if (["ACCEPTED", "READY_TO_SHIP", "PACKED"].includes(value ?? "")) return "CONFIRMED";
  if (["SHIPPED", "IN_TRANSIT", "DISPATCHED"].includes(value ?? "")) return "SHIPPED";
  if (value === "DELIVERED") return "DELIVERED";
  if (value === "CANCELLED") return "CANCELLED";
  if (["RETURNED", "RTO"].includes(value ?? "")) return "RETURNED";
  return "UNKNOWN";
}
