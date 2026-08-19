export function getPublicEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!supabaseUrl || !supabaseAnonKey || !appUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and NEXT_PUBLIC_APP_URL are required");
  }

  const parsedSupabaseUrl = new URL(supabaseUrl);
  if (parsedSupabaseUrl.pathname !== "/" && parsedSupabaseUrl.pathname !== "") {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be the Supabase project URL, not a REST/Auth endpoint URL");
  }

  const parsedAppUrl = new URL(appUrl);
  const localHost = ["localhost", "127.0.0.1"].includes(parsedAppUrl.hostname);
  if (process.env.NODE_ENV === "production" && parsedAppUrl.protocol !== "https:" && !localHost) {
    throw new Error("NEXT_PUBLIC_APP_URL must use HTTPS in production");
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
    appUrl: parsedAppUrl.origin
  };
}
