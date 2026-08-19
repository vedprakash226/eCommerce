import { z } from "zod";

export const subscriptionPlanSchema = z.enum(["MONTHLY", "ANNUAL"]);

export const subscriptionCheckoutSchema = z.object({
  plan: subscriptionPlanSchema
});

export type SubscriptionPlanInput = z.infer<typeof subscriptionPlanSchema>;
