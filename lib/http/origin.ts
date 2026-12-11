import "server-only";

import { headers } from "next/headers";

import { getServerEnv } from "@/lib/env/server";

/**
 * The public origin for links sent by email. Prefers the configured site URL; otherwise the
 * request host (Vercel sets x-forwarded-host and x-forwarded-proto). Supabase only honours
 * redirect URLs on the project's allowlist, so a forged host cannot redirect elsewhere.
 */
export async function requestOrigin(): Promise<string> {
  const { siteUrl } = getServerEnv();
  if (siteUrl) return siteUrl;

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}
