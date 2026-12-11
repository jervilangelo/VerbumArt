import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { parseServerEnv } from "@/lib/env/schema";

/**
 * Refreshes the Supabase session cookie on every matched request (MASTER_PLAN §2: "refresh cookies
 * using the framework-compatible SSR proxy"). Authorization is never decided here: pages, route
 * handlers and RLS each verify the session themselves.
 */
export async function refreshSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  let env;
  try {
    env = parseServerEnv(process.env);
  } catch {
    return response;
  }
  if (env.supabase === null) return response;

  const supabase = createServerClient(env.supabase.url, env.supabase.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        // Responses that rotate session cookies must never be cached by a CDN.
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });

  // Validates the JWT and refreshes it when close to expiry. Must run before the response is built.
  await supabase.auth.getClaims();
  return response;
}
