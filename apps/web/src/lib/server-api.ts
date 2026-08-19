import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";

type ApiError = { error?: { message?: string; code?: string; requestId?: string } };

export class ApiRequestError extends Error {
  constructor(message: string, readonly code?: string, readonly requestId?: string) {
    super(message);
    this.name = "ApiRequestError";
  }
}

function apiBaseUrl() {
  const value = process.env.API_URL;
  if (!value) {
    if (process.env.NODE_ENV === "production") throw new Error("API_URL is required in production");
    return "http://localhost:4000";
  }
  return new URL(value).origin;
}

export async function requireAuthenticatedUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return { user, supabase };
}

export async function apiServerFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const { supabase } = await requireAuthenticatedUser();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) redirect("/login");
  const response = await fetch(`${apiBaseUrl()}/api/v1${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      authorization: `Bearer ${session.access_token}`,
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers
    },
    signal: init?.signal ?? AbortSignal.timeout(15_000)
  });
  if (response.status === 401) redirect("/login");
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as ApiError | null;
    throw new ApiRequestError(payload?.error?.message ?? "The request could not be completed", payload?.error?.code, payload?.error?.requestId);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
