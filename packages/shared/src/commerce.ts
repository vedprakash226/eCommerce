import { z } from "zod";

export const marketplaceCodeSchema = z.enum(["AMAZON", "FLIPKART", "MEESHO", "CSV"]);
export const marketplaceCapabilitySchema = z.enum(["ORDERS", "RETURNS", "SETTLEMENTS", "PRODUCTS", "INVENTORY"]);
export const orderStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
  "UNKNOWN"
]);
export const returnStatusSchema = z.enum([
  "REQUESTED",
  "APPROVED",
  "IN_TRANSIT",
  "RECEIVED",
  "REFUNDED",
  "REJECTED",
  "UNKNOWN"
]);
export const reconciliationStatusSchema = z.enum(["MATCHED", "PENDING", "MISMATCH", "UNKNOWN"]);

const optionalDate = z.iso.datetime({ offset: true }).optional();
const listLimit = z.coerce.number().int().min(1).max(100).default(50);

export const orderQuerySchema = z.object({
  marketplace: marketplaceCodeSchema.optional(),
  status: orderStatusSchema.optional(),
  from: optionalDate,
  to: optionalDate,
  search: z.string().trim().max(120).optional(),
  cursor: z.string().trim().max(300).optional(),
  limit: listLimit
});

export const returnQuerySchema = z.object({
  marketplace: marketplaceCodeSchema.optional(),
  status: returnStatusSchema.optional(),
  from: optionalDate,
  to: optionalDate,
  cursor: z.string().trim().max(300).optional(),
  limit: listLimit
});

export const settlementQuerySchema = z.object({
  marketplace: marketplaceCodeSchema.optional(),
  status: reconciliationStatusSchema.optional(),
  from: optionalDate,
  to: optionalDate,
  cursor: z.string().trim().max(300).optional(),
  limit: listLimit
});

export const productSchema = z.object({
  masterSku: z.string().trim().min(1).max(120).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1).max(240)
});

export const productCostSchema = z.object({
  marketplaceCode: marketplaceCodeSchema,
  amount: z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter a valid non-negative amount"),
  currency: z.literal("INR").default("INR"),
  effectiveFrom: z.iso.date(),
  notes: z.string().trim().max(500).optional()
});

export const productMappingSchema = z.object({
  productId: z.uuid()
});

export const notificationPreferencesSchema = z.object({
  notifySyncFailures: z.boolean(),
  notifySettlementMismatch: z.boolean(),
  notifyImportFailures: z.boolean()
});

export type MarketplaceCode = z.infer<typeof marketplaceCodeSchema>;
export type MarketplaceCapability = z.infer<typeof marketplaceCapabilitySchema>;
export type OrderQuery = z.infer<typeof orderQuerySchema>;

export type MoneyDto = {
  amount: string;
  currency: string;
};

export type CursorPage<T> = {
  items: T[];
  page: {
    nextCursor: string | null;
    hasMore: boolean;
  };
};

export type ApiErrorDto = {
  error: {
    code: string;
    message: string;
    requestId?: string;
    fieldErrors?: Record<string, string[]>;
  };
};
