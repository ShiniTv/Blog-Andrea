import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/** Cliente con service role — solo en endpoints de servidor. */
export function createServiceSupabase(): SupabaseClient<Database> | null {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getRecoverySigningSecret(): string | null {
  return (
    import.meta.env.SUPABASE_SERVICE_ROLE_KEY ||
    import.meta.env.RECOVERY_SIGNING_SECRET ||
    null
  );
}
