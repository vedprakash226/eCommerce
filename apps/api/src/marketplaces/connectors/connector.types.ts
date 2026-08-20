import type { MarketplaceCapability, MarketplaceCode } from "@ecommerce/shared";

export type ConnectorCredentials = Record<string, string>;
export type ConnectionHealth = { status: "CONNECTED" | "REAUTH_REQUIRED" | "SYNC_FAILED"; externalSellerId?: string };
export type NormalizedOrderItem = {
  externalItemId: string;
  sku: string;
  title: string;
  quantity: number;
  unitPrice: string;
  lineTotal?: string;
};
export type NormalizedOrder = {
  externalOrderId: string;
  orderDate: Date;
  status: "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "RETURNED" | "UNKNOWN";
  currency: string;
  revenue: string;
  marketplaceFees?: string;
  refunds?: string;
  returnCosts?: string;
  items: NormalizedOrderItem[];
  itemsComplete?: boolean;
};
export type SyncPage<T> = { records: T[]; nextCursor?: string; hasMore?: boolean };

export interface MarketplaceConnector {
  readonly marketplace: MarketplaceCode;
  readonly capabilities: readonly MarketplaceCapability[];
  validateConnection(credentials: ConnectorCredentials): Promise<ConnectionHealth>;
  syncOrders(credentials: ConnectorCredentials, cursor?: string): Promise<SyncPage<NormalizedOrder>>;
}
