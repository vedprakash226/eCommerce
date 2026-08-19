import { z } from "zod";
import { marketplaceCodeSchema } from "./commerce.js";

const csvContent = z.string().min(1, "CSV file is empty").max(5_000_000, "CSV file exceeds the 5 MB limit");
export const importTypeSchema = z.enum(["ORDERS", "RETURNS", "SETTLEMENTS"]);

export const importPreviewSchema = z.object({
  fileName: z.string().trim().min(1).max(180).regex(/\.csv$/i, "Only CSV files are supported"),
  marketplaceCode: marketplaceCodeSchema.exclude(["AMAZON", "FLIPKART"]),
  importType: importTypeSchema.default("ORDERS"),
  content: csvContent,
  mapping: z.record(z.string(), z.string()).optional()
});

export const importConfirmSchema = importPreviewSchema.extend({
  expectedHash: z.string().regex(/^[a-f0-9]{64}$/i).optional()
});

export const requiredOrderCsvHeaders = [
  "order_id",
  "order_date",
  "status",
  "sku",
  "product_name",
  "quantity",
  "selling_price"
] as const;

export const requiredReturnCsvHeaders = ["return_id", "order_id", "return_date", "status", "type", "quantity"] as const;
export const requiredSettlementCsvHeaders = ["settlement_id", "settlement_date", "expected_amount"] as const;

export type ImportPreviewInput = z.infer<typeof importPreviewSchema>;
export type ImportConfirmInput = z.infer<typeof importConfirmSchema>;
