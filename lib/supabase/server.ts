import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getServerEnv } from "@/lib/env/server";
import { ApiError } from "@/lib/http/errors";

import type { Database } from "./database.types";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AppSupabaseClient = SupabaseClient<Database>;

/**
 * A request-scoped Supabase client acting as the signed-in user (publishable key + session
 * cookies). Every query runs under RLS. Never create a client with an elevated key here.
 */
export async function createSupabaseServerClient(): Promise<AppSupabaseClient> {
  // Reading cookies first marks every caller as dynamic, even when Supabase is not configured.
  const cookieStore = await cookies();
  const { supabase } = getServerEnv();
  if (supabase === null) {
    throw new ApiError(503, "not_configured", "Accounts are not available in this environment.");
  }

  return createServerClient<Database>(supabase.url, supabase.publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components cannot set cookies. The proxy refreshes the session on the next request.
        }
      },
    },
  });
}

/** Whether accounts are available in this deployment. */
export function isSupabaseConfigured(): boolean {
  return getServerEnv().supabase !== null;
}
