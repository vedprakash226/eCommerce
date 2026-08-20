"use server";

import type { SellerProfileInput } from "@ecommerce/shared";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ApiRequestError, apiServerFetch } from "../../lib/server-api";

export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

async function execute<T>(operation: () => Promise<T>, paths: string[] = []): Promise<ActionResult<T>> {
  try {
    const data = await operation();
    paths.forEach((path) => revalidatePath(path));
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiRequestError) {
      return { ok: false, error: `${error.message}${error.requestId ? ` (Request ID: ${error.requestId})` : ""}` };
    }
    return { ok: false, error: error instanceof Error ? error.message : "The request could not be completed" };
  }
}

export async function saveProfile(input: SellerProfileInput) {
  return execute(() => apiServerFetch("/profile", { method: "PUT", body: JSON.stringify(input) }), ["/settings/profile", "/dashboard"]);
}

export async function saveNotificationPreferences(input: { notifySyncFailures: boolean; notifySettlementMismatch: boolean }) {
  return execute(() => apiServerFetch("/profile/notification-preferences", { method: "PUT", body: JSON.stringify(input) }), ["/settings/notifications"]);
}

export async function startFlipkartAuthorization() {
  return execute<{ authorizeUrl: string }>(() => apiServerFetch("/marketplace-connections/flipkart/authorization-sessions", { method: "POST" }));
}

export async function connectMeesho(input: { sellerId: string; accessToken: string }) {
  return execute(() => apiServerFetch("/marketplace-connections/meesho", { method: "POST", body: JSON.stringify(input) }), ["/settings/connections"]);
}

export async function syncConnection(id: string) {
  return execute(() => apiServerFetch(`/marketplace-connections/${encodeURIComponent(id)}/sync`, { method: "POST" }), ["/settings/connections", "/dashboard"]);
}

export async function disconnectConnection(id: string) {
  return execute(() => apiServerFetch(`/marketplace-connections/${encodeURIComponent(id)}/disconnect`, { method: "POST" }), ["/settings/connections", "/dashboard"]);
}

export async function startSubscription(plan: "MONTHLY" | "ANNUAL") {
  return execute<{ shortUrl: string | null }>(() => apiServerFetch("/subscription/checkout", { method: "POST", body: JSON.stringify({ plan }) }), ["/settings/subscription"]);
}

export async function cancelSubscription() {
  return execute(() => apiServerFetch("/subscription/cancel", { method: "POST" }), ["/settings/subscription"]);
}
