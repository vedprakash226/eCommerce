import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ConnectorError } from "../connectors/connector.error";
import type { ConnectorCredentials, MarketplaceConnector, NormalizedOrder, NormalizedOrderItem, SyncPage } from "../connectors/connector.types";

type FlipkartPriceComponents = {
  sellingPrice?: number | string;
  totalPrice?: number | string;
};
type FlipkartOrderItem = {
  orderId?: string;
  orderItemId?: string;
  sku?: string;
  fsn?: string;
  quantity?: number;
  orderDate?: string;
  status?: string;
  priceComponents?: FlipkartPriceComponents;
};
type FlipkartShipment = { shipmentId?: string; orderItems?: FlipkartOrderItem[] };
type FlipkartPage = { shipments?: FlipkartShipment[]; nextPageUrl?: string; hasMore?: boolean };
type Cursor = { stage: number; nextPageUrl?: string };

const endpoint = "https://api.flipkart.net";
const stages = [
  { type: "preDispatch", states: ["APPROVED", "PACKING_IN_PROGRESS", "PACKED", "READY_TO_DISPATCH"] },
  { type: "postDispatch", states: ["PICKUP_COMPLETE", "SHIPPED", "DELIVERED"], shipmentTypes: ["NORMAL"] },
  { type: "postDispatch", states: ["PICKUP_COMPLETE", "SHIPPED", "DELIVERED"], shipmentTypes: ["SELF"] },
  { type: "cancelled", states: ["CANCELLED"], cancellationType: "marketplaceCancellation" },
  { type: "cancelled", states: ["CANCELLED"], cancellationType: "sellerCancellation" },
  { type: "cancelled", states: ["CANCELLED"], cancellationType: "buyerCancellation" }
] as const;

@Injectable()
export class FlipkartConnector implements MarketplaceConnector {
  readonly marketplace = "FLIPKART" as const;
  readonly capabilities = ["ORDERS"] as const;

  constructor(private readonly config: ConfigService) {}

  async validateConnection(credentials: ConnectorCredentials) {
    const accessToken = await this.accessToken(credentials);
    await this.requestPage(accessToken, { stage: 0 });
    return { status: "CONNECTED" as const };
  }

  async syncOrders(credentials: ConnectorCredentials, cursor?: string): Promise<SyncPage<NormalizedOrder>> {
    const accessToken = await this.accessToken(credentials);
    const state = cursor ? decodeCursor(cursor) : { stage: 0 };
    const page = await this.requestPage(accessToken, state);
    const records = normalizeFlipkartShipments(page.shipments ?? []);
    if (page.hasMore && !page.nextPageUrl) {
      throw new ConnectorError("VALIDATION", "Flipkart pagination response was incomplete");
    }
    if (page.hasMore && page.nextPageUrl) {
      return { records, hasMore: true, nextCursor: encodeCursor({ stage: state.stage, nextPageUrl: page.nextPageUrl }) };
    }
    if (state.stage < stages.length - 1) {
      return { records, hasMore: true, nextCursor: encodeCursor({ stage: state.stage + 1 }) };
    }
    return { records, hasMore: false };
  }

  private async requestPage(accessToken: string, cursor: Cursor): Promise<FlipkartPage> {
    const nextUrl = cursor.nextPageUrl ? safeFlipkartUrl(cursor.nextPageUrl) : undefined;
    const response = await fetch(nextUrl ?? `${endpoint}/sellers/v3/shipments/filter`, {
      method: nextUrl ? "GET" : "POST",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: nextUrl ? undefined : JSON.stringify({
        filter: { ...stages[cursor.stage], orderDate: { from: new Date(Date.now() - 30 * 24 * 60 * 60 * 1_000).toISOString() } },
        pagination: { pageSize: 20 },
        sort: { field: "dispatchByDate", order: "asc" }
      }),
      signal: AbortSignal.timeout(15_000)
    });
    if (response.status === 401 || response.status === 403) throw new ConnectorError("AUTHORIZATION", "Flipkart authorization has expired");
    if (response.status === 429) throw new ConnectorError("RATE_LIMIT", "Flipkart rate limit reached", true);
    if (response.status >= 500) throw new ConnectorError("UNAVAILABLE", "Flipkart service is unavailable", true);
    if (!response.ok) throw new ConnectorError("VALIDATION", "Flipkart rejected the synchronization request");
    return await response.json() as FlipkartPage;
  }

  private async accessToken(credentials: ConnectorCredentials) {
    if (credentials.accessToken && (!credentials.accessTokenExpiresAt || Date.parse(credentials.accessTokenExpiresAt) > Date.now() + 60_000)) {
      return credentials.accessToken;
    }
    if (!credentials.refreshToken) throw new ConnectorError("AUTHORIZATION", "Flipkart authorization must be renewed");
    const clientId = this.config.get<string>("FLIPKART_OAUTH_CLIENT_ID");
    const clientSecret = this.config.get<string>("FLIPKART_OAUTH_CLIENT_SECRET");
    if (!clientId || !clientSecret) throw new ConnectorError("NOT_CONFIGURED", "Flipkart OAuth is not configured");
    const url = new URL(`${endpoint}/oauth-service/oauth/token`);
    url.searchParams.set("grant_type", "refresh_token");
    url.searchParams.set("refresh_token", credentials.refreshToken);
    const response = await fetch(url, {
      headers: { authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}` },
      signal: AbortSignal.timeout(15_000)
    });
    if (response.status === 400 || response.status === 401) throw new ConnectorError("AUTHORIZATION", "Flipkart authorization must be renewed");
    if (!response.ok) throw new ConnectorError("UNAVAILABLE", "Flipkart authorization service is unavailable", true);
    const data = await response.json() as { access_token?: string };
    if (!data.access_token) throw new ConnectorError("VALIDATION", "Flipkart authorization response was invalid");
    return data.access_token;
  }
}

export function normalizeFlipkartShipments(shipments: FlipkartShipment[]): NormalizedOrder[] {
  const orders = new Map<string, { date: Date; statuses: string[]; items: NormalizedOrderItem[]; revenue: bigint }>();
  for (const shipment of shipments) {
    for (const item of shipment.orderItems ?? []) {
      if (!item.orderId || !item.orderItemId || !item.sku || !item.orderDate || !item.quantity || item.quantity < 1) {
        throw new ConnectorError("VALIDATION", "Flipkart returned an order item with missing required fields");
      }
      const orderDate = new Date(item.orderDate);
      if (Number.isNaN(orderDate.getTime())) throw new ConnectorError("VALIDATION", "Flipkart returned an invalid order date");
      const lineTotal = money(item.priceComponents?.totalPrice ?? item.priceComponents?.sellingPrice);
      const unitPrice = item.priceComponents?.sellingPrice !== undefined
        ? money(item.priceComponents.sellingPrice)
        : minorToMoney(moneyToMinor(lineTotal) / BigInt(item.quantity));
      const order = orders.get(item.orderId) ?? { date: orderDate, statuses: [], items: [], revenue: 0n };
      order.statuses.push(item.status ?? "UNKNOWN");
      order.revenue += moneyToMinor(lineTotal);
      order.items.push({
        externalItemId: item.orderItemId,
        sku: item.sku,
        title: item.fsn || item.sku,
        quantity: item.quantity,
        unitPrice,
        lineTotal
      });
      orders.set(item.orderId, order);
    }
  }
  return [...orders.entries()].map(([externalOrderId, order]) => ({
    externalOrderId,
    orderDate: order.date,
    status: flipkartStatus(order.statuses),
    currency: "INR",
    revenue: minorToMoney(order.revenue),
    items: order.items,
    itemsComplete: false
  }));
}

function safeFlipkartUrl(value: string) {
  const url = new URL(value, endpoint);
  if (url.protocol !== "https:" || url.origin !== endpoint || !url.pathname.startsWith("/sellers/")) {
    throw new ConnectorError("VALIDATION", "Flipkart returned an unsafe pagination URL");
  }
  return url.toString();
}

function encodeCursor(cursor: Cursor) { return Buffer.from(JSON.stringify(cursor)).toString("base64url"); }
function decodeCursor(value: string): Cursor {
  try {
    const cursor = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Cursor;
    if (!Number.isInteger(cursor.stage) || cursor.stage < 0 || cursor.stage >= stages.length) throw new Error();
    if (cursor.nextPageUrl) safeFlipkartUrl(cursor.nextPageUrl);
    return cursor;
  } catch (error) {
    if (error instanceof ConnectorError) throw error;
    throw new ConnectorError("VALIDATION", "Flipkart synchronization cursor is invalid");
  }
}

function money(value: number | string | undefined) {
  const text = String(value ?? "");
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new ConnectorError("VALIDATION", "Flipkart returned an invalid monetary amount");
  return `${match[1]}.${(match[2] ?? "").padEnd(2, "0")}`;
}
function moneyToMinor(value: string) { const [whole, fraction] = value.split("."); return BigInt(whole!) * 100n + BigInt(fraction!); }
function minorToMoney(value: bigint) { return `${value / 100n}.${(value % 100n).toString().padStart(2, "0")}`; }
function flipkartStatus(statuses: string[]): NormalizedOrder["status"] {
  if (statuses.some((status) => status === "RETURNED")) return "RETURNED";
  if (statuses.every((status) => status === "CANCELLED")) return "CANCELLED";
  if (statuses.every((status) => status === "DELIVERED")) return "DELIVERED";
  if (statuses.some((status) => ["SHIPPED", "PICKUP_COMPLETE", "DELIVERED"].includes(status))) return "SHIPPED";
  if (statuses.some((status) => ["APPROVED", "PACKING_IN_PROGRESS", "PACKED", "READY_TO_DISPATCH"].includes(status))) return "CONFIRMED";
  return "UNKNOWN";
}
