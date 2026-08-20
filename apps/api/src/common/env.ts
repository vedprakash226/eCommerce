import { z } from "zod";

const optionalUrl = z.string().url().optional().or(z.literal(""));
const optionalHttpsUrl = z.string().url().refine((value) => new URL(value).protocol === "https:", "Must use HTTPS").optional().or(z.literal(""));
const encryptionKey = z.string().refine((value) => {
  try { return Buffer.from(value, "base64").length === 32; } catch { return false; }
}, "Must be a base64-encoded 32-byte key");
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(2).default(0),
  WEB_ORIGIN: z.string().min(1).default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1),
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_JWT_SECRET: z.string().min(16).optional(),
  MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY: encryptionKey,
  FLIPKART_OAUTH_CLIENT_ID: z.string().optional(),
  FLIPKART_OAUTH_CLIENT_SECRET: z.string().optional(),
  FLIPKART_OAUTH_REDIRECT_URI: optionalUrl,
  MEESHO_API_BASE_URL: optionalHttpsUrl,
  MEESHO_API_ORDERS_PATH: z.string().regex(/^\/(?!\/)/, "Must be an absolute path on the configured API host").optional(),
  APP_URL: optionalUrl,
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_MONTHLY_PLAN_ID: z.string().optional(),
  RAZORPAY_ANNUAL_PLAN_ID: z.string().optional(),
  SENTRY_DSN: optionalUrl
}).superRefine((config, context) => {
  const groups = [
    { name: "Flipkart", keys: ["FLIPKART_OAUTH_CLIENT_ID", "FLIPKART_OAUTH_CLIENT_SECRET", "FLIPKART_OAUTH_REDIRECT_URI"] as const },
    { name: "Meesho", keys: ["MEESHO_API_BASE_URL", "MEESHO_API_ORDERS_PATH"] as const },
    { name: "Razorpay", keys: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "RAZORPAY_MONTHLY_PLAN_ID", "RAZORPAY_ANNUAL_PLAN_ID"] as const }
  ];
  for (const group of groups) {
    const configured = group.keys.filter((key) => Boolean(config[key]));
    if (configured.length > 0 && configured.length < group.keys.length) {
      context.addIssue({ code: "custom", path: [group.keys.find((key) => !config[key])!], message: `${group.name} configuration must be complete` });
    }
  }
});

export function validateEnv(config: Record<string, unknown>) {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid API environment: ${details}`);
  }
  return result.data;
}
