import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { ConnectorCredentials, MarketplaceConnector, NormalizedOrder, NormalizedOrderItem, SyncPage } from "../connectors/connector.types";
import { ConnectorError } from "../connectors/connector.error";

type AmazonMoney = { Amount?: string; CurrencyCode?: string };
type AmazonOrder = { AmazonOrderId?: string; PurchaseDate?: string; OrderStatus?: string; OrderTotal?: AmazonMoney };
type AmazonOrderItem = { OrderItemId?: string; SellerSKU?: string; Title?: string; QuantityOrdered?: number; ItemPrice?: AmazonMoney };

@Injectable()
export class AmazonConnector implements MarketplaceConnector {
  readonly marketplace = "AMAZON" as const;
  readonly capabilities = ["ORDERS"] as const;
  private readonly endpoint = "https://sellingpartnerapi-eu.amazon.com";

  constructor(private readonly config: ConfigService) {}

  async validateConnection(credentials: ConnectorCredentials) {
    await this.syncOrders(credentials);
    return { status: "CONNECTED" as const };
  }

  async syncOrders(credentials: ConnectorCredentials, cursor?: string): Promise<SyncPage<NormalizedOrder>> {
    const accessToken = await this.accessToken(credentials.refreshToken);
    const url = new URL("/orders/v0/orders", this.endpoint);
    url.searchParams.set("MarketplaceIds", credentials.marketplaceId || "A21TJRUUN4KGV");
    url.searchParams.set("MaxResultsPerPage", "20");
    const checkpoint = this.parseCursor(cursor);
    const cycleWatermark = checkpoint.nextToken ? checkpoint.watermark : new Date().toISOString();
    if (checkpoint.nextToken) url.searchParams.set("NextToken", checkpoint.nextToken);
    else url.searchParams.set("LastUpdatedAfter", checkpoint.updatedAfter ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());

    const response = await this.get<{ payload?: { Orders?: AmazonOrder[]; NextToken?: string } }>(url, accessToken);
    const orders = await Promise.all((response.payload?.Orders ?? []).map(async (order) => {
      if (!order.AmazonOrderId) throw new ConnectorError("VALIDATION", "Amazon returned an order without an ID");
      return normalizeAmazonOrder(order, await this.orderItems(order.AmazonOrderId, accessToken));
    }));
    const nextToken = response.payload?.NextToken;
    return {
      records: orders,
      hasMore: Boolean(nextToken),
      nextCursor: nextToken
        ? JSON.stringify({ nextToken, updatedAfter: checkpoint.updatedAfter, watermark: cycleWatermark })
        : JSON.stringify({ updatedAfter: cycleWatermark })
    };
  }

  private parseCursor(cursor?: string): { nextToken?: string; updatedAfter?: string; watermark?: string } {
    if (!cursor) return {};
    try {
      const parsed = JSON.parse(cursor) as { nextToken?: unknown; updatedAfter?: unknown; watermark?: unknown };
      return {
        ...(typeof parsed.nextToken === "string" ? { nextToken: parsed.nextToken } : {}),
        ...(typeof parsed.updatedAfter === "string" ? { updatedAfter: parsed.updatedAfter } : {}),
        ...(typeof parsed.watermark === "string" ? { watermark: parsed.watermark } : {})
      };
    } catch {
      return { nextToken: cursor, watermark: new Date().toISOString() };
    }
  }

  private async accessToken(refreshToken?: string): Promise<string> {
    const clientId = this.config.get<string>("AMAZON_LWA_CLIENT_ID");
    const clientSecret = this.config.get<string>("AMAZON_LWA_CLIENT_SECRET");
    if (!clientId || !clientSecret || !refreshToken) throw new ConnectorError("NOT_CONFIGURED", "Amazon connection is not configured");
    const response = await fetch("https://api.amazon.com/auth/o2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(15_000)
    });
    if (response.status === 400 || response.status === 401) throw new ConnectorError("AUTHORIZATION", "Amazon authorization has expired");
    if (!response.ok) throw new ConnectorError("UNAVAILABLE", "Amazon authorization service is unavailable", true);
    const data = await response.json() as { access_token?: string };
    if (!data.access_token) throw new ConnectorError("VALIDATION", "Amazon authorization response was invalid");
    return data.access_token;
  }

  private async orderItems(orderId: string, accessToken: string): Promise<AmazonOrderItem[]> {
    const items: AmazonOrderItem[] = [];
    let nextToken: string | undefined;
    for (let page = 0; page < 100; page += 1) {
      const url = new URL(`/orders/v0/orders/${encodeURIComponent(orderId)}/orderItems`, this.endpoint);
      if (nextToken) url.searchParams.set("NextToken", nextToken);
      const response = await this.get<{ payload?: { OrderItems?: AmazonOrderItem[]; NextToken?: string } }>(url, accessToken);
      items.push(...(response.payload?.OrderItems ?? []));
      nextToken = response.payload?.NextToken;
      if (!nextToken) return items;
    }
    throw new ConnectorError("VALIDATION", "Amazon order items exceeded the pagination safety limit");
  }

  private async get<T>(url: URL, accessToken: string): Promise<T> {
    const response = await fetch(url, { headers: { "x-amz-access-token": accessToken, accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
    if (response.status === 401 || response.status === 403) throw new ConnectorError("AUTHORIZATION", "Amazon authorization has expired");
    if (response.status === 429) throw new ConnectorError("RATE_LIMIT", "Amazon rate limit reached", true);
    if (response.status >= 500) throw new ConnectorError("UNAVAILABLE", "Amazon service is unavailable", true);
    if (!response.ok) throw new ConnectorError("VALIDATION", "Amazon rejected the sync request");
    return response.json() as Promise<T>;
  }
}

export function normalizeAmazonOrder(order: AmazonOrder, sourceItems: AmazonOrderItem[]): NormalizedOrder {
  if (!order.AmazonOrderId || !order.PurchaseDate) throw new ConnectorError("VALIDATION", "Amazon order is missing required fields");
  const currency = order.OrderTotal?.CurrencyCode ?? sourceItems[0]?.ItemPrice?.CurrencyCode ?? "INR";
  if (currency !== "INR") throw new ConnectorError("VALIDATION", "Amazon India returned an unsupported currency");
  const items: NormalizedOrderItem[] = sourceItems.map((item, index) => {
    const quantity = Math.max(1, item.QuantityOrdered ?? 1);
    const lineTotal = item.ItemPrice?.Amount ?? "0.00";
    return {
      externalItemId: item.OrderItemId ?? `${order.AmazonOrderId}-${index + 1}`,
      sku: (item.SellerSKU ?? "UNKNOWN").trim().toUpperCase(),
      title: item.Title?.trim() || "Unnamed product",
      quantity,
      unitPrice: divideMoney(lineTotal, quantity),
      lineTotal
    };
  });
  return {
    externalOrderId: order.AmazonOrderId,
    orderDate: new Date(order.PurchaseDate),
    status: amazonOrderStatus(order.OrderStatus),
    currency,
    revenue: order.OrderTotal?.Amount ?? sumMoney(items.map((item) => item.lineTotal ?? "0.00")),
    items
  };
}

function divideMoney(amount: string, divisor: number): string {
  const minor = moneyToMinor(amount);
  const rounded = (minor + BigInt(Math.floor(divisor / 2))) / BigInt(divisor);
  return minorToMoney(rounded);
}

function sumMoney(amounts: string[]): string {
  return minorToMoney(amounts.reduce((sum, amount) => sum + moneyToMinor(amount), 0n));
}

function moneyToMinor(amount: string): bigint {
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(amount)) throw new ConnectorError("VALIDATION", "Amazon returned an invalid monetary amount");
  const negative = amount.startsWith("-");
  const [whole, fraction = ""] = amount.replace("-", "").split(".");
  const value = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
  return negative ? -value : value;
}

function minorToMoney(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  return `${negative ? "-" : ""}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, "0")}`;
}

function amazonOrderStatus(status?: string): NormalizedOrder["status"] {
  const statuses: Record<string, NormalizedOrder["status"]> = {
    Pending: "PENDING", Unshipped: "CONFIRMED", PartiallyShipped: "SHIPPED", Shipped: "SHIPPED",
    InvoiceUnconfirmed: "CONFIRMED", Canceled: "CANCELLED", Unfulfillable: "CANCELLED"
  };
  return status ? statuses[status] ?? "UNKNOWN" : "UNKNOWN";
}
