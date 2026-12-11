import type { SupabasePublicConfig } from "@/lib/env/schema";

/** Database probe outcomes. Codes only: no hostnames, keys or provider bodies leave this module. */
export type DependencyStatus = "ok" | "not_configured" | "timeout" | "unreachable" | "error";

export interface ReadinessReport {
  ready: boolean;
  checks: { database: DependencyStatus };
}

export interface ProbeOptions {
  /** Injected for tests. Defaults to the global fetch. */
  fetch?: typeof fetch;
  /** MASTER_PLAN §8: the readiness probe times out after two seconds. */
  timeoutMs?: number;
}

export const READINESS_TIMEOUT_MS = 2_000;

/**
 * Call the `public.readiness_probe()` function through the Supabase Data API. Success proves the API
 * gateway, PostgREST and Postgres all answer with the deployment's own publishable key.
 */
export async function probeDatabase(
  supabase: SupabasePublicConfig | null,
  { fetch: fetchImpl = fetch, timeoutMs = READINESS_TIMEOUT_MS }: ProbeOptions = {},
): Promise<DependencyStatus> {
  if (supabase === null) return "not_configured";

  try {
    const response = await fetchImpl(`${supabase.url}/rest/v1/rpc/readiness_probe`, {
      method: "POST",
      headers: {
        apikey: supabase.publishableKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: "{}",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      await response.body?.cancel();
      return "error";
    }

    const body: unknown = await response.json();
    return body === true ? "ok" : "error";
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return "timeout";
    }
    if (error instanceof TypeError) return "unreachable";
    return "error";
  }
}

export async function checkReadiness(
  supabase: SupabasePublicConfig | null,
  options?: ProbeOptions,
): Promise<ReadinessReport> {
  const database = await probeDatabase(supabase, options);
  return { ready: database === "ok", checks: { database } };
}
