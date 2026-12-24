import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null | undefined;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (browserClient !== undefined) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !key?.startsWith("sb_publishable_")) {
    browserClient = null;
    return browserClient;
  }

  try {
    browserClient = createClient(url, key, {
      auth: { detectSessionInUrl: false },
    });
  } catch {
    browserClient = null;
  }

  return browserClient;
}
