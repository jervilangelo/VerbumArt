import {
  ProviderError,
  quoteCandidateSchema,
  type DiscoveryQuery,
  type QuoteCandidate,
  type QuoteProvider,
} from "./types";

/**
 * Runs discovery across a workspace's sources (MASTER_PLAN §3, §4.1). Each source is gated on its
 * recorded access permission and isolated from the others: one source failing, timing out or
 * rate limiting never blocks the rest. Results use the §3 output vocabulary.
 */

export interface SourceAccess {
  id: string;
  enabled: boolean;
  accessMode: "manual" | "feed" | "api" | "permitted_automation";
  permissions: { automatedAccess?: string };
}

export type SourceResult =
  | {
      sourceId: string;
      status: "ok";
      code: "discovered";
      candidates: QuoteCandidate[];
      rejected: number;
      nextCursor: string | null;
    }
  | { sourceId: string; status: "skip"; code: "source_disabled" | "access_not_permitted" }
  | {
      sourceId: string;
      status: "retry";
      code: "rate_limited" | "unavailable" | "timeout";
      retryAfterMs?: number;
    }
  | { sourceId: string; status: "fail"; code: "forbidden" | "invalid_response" | "provider_error" };

export const DEFAULT_PROVIDER_TIMEOUT_MS = 10_000;
export const MAX_DISCOVERY_COUNT = 24;

/** §4.1: automated discovery only with an allowed access mode and recorded permission. */
export function automatedAccessAllowed(source: SourceAccess): boolean {
  return source.enabled && source.accessMode !== "manual" && source.permissions.automatedAccess === "granted";
}

export async function discoverFromSource(
  source: SourceAccess,
  provider: QuoteProvider,
  query: DiscoveryQuery,
  { timeoutMs = DEFAULT_PROVIDER_TIMEOUT_MS, signal }: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<SourceResult> {
  if (!source.enabled) return { sourceId: source.id, status: "skip", code: "source_disabled" };
  if (!automatedAccessAllowed(source))
    return { sourceId: source.id, status: "skip", code: "access_not_permitted" };

  const bounded: DiscoveryQuery = {
    ...query,
    count: Math.min(Math.max(query.count, 1), MAX_DISCOVERY_COUNT),
  };
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

  try {
    const page = await provider.discover(bounded, combined);
    if (!page || !Array.isArray(page.candidates)) {
      return { sourceId: source.id, status: "fail", code: "invalid_response" };
    }
    const candidates: QuoteCandidate[] = [];
    let rejected = 0;
    for (const raw of page.candidates.slice(0, bounded.count)) {
      const parsed = quoteCandidateSchema.safeParse(raw);
      if (parsed.success) candidates.push(parsed.data);
      else rejected += 1;
    }
    const nextCursor =
      typeof page.nextCursor === "string" && page.nextCursor.length <= 512 ? page.nextCursor : null;
    return { sourceId: source.id, status: "ok", code: "discovered", candidates, rejected, nextCursor };
  } catch (error) {
    if (timeout.aborted) return { sourceId: source.id, status: "retry", code: "timeout" };
    if (error instanceof ProviderError) {
      switch (error.kind) {
        case "rate_limited":
          return {
            sourceId: source.id,
            status: "retry",
            code: "rate_limited",
            ...(error.retryAfterMs !== undefined ? { retryAfterMs: error.retryAfterMs } : {}),
          };
        case "unavailable":
          return { sourceId: source.id, status: "retry", code: "unavailable" };
        case "forbidden":
          return { sourceId: source.id, status: "fail", code: "forbidden" };
        case "invalid_response":
          return { sourceId: source.id, status: "fail", code: "invalid_response" };
      }
    }
    return { sourceId: source.id, status: "fail", code: "provider_error" };
  }
}

/** Discovers from every source concurrently; failures stay per source. */
export async function runDiscovery(
  sources: { source: SourceAccess; provider: QuoteProvider }[],
  query: DiscoveryQuery,
  options?: { timeoutMs?: number; signal?: AbortSignal },
): Promise<SourceResult[]> {
  return Promise.all(
    sources.map(({ source, provider }) => discoverFromSource(source, provider, query, options)),
  );
}
