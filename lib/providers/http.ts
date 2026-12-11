/**
 * Hardened HTTP for external providers (MASTER_PLAN §9): https only, an explicit host allowlist,
 * no redirects, a timeout, a response size cap, and typed errors. Response bodies are untrusted
 * and must be validated by the caller.
 */

export type ProviderErrorKind = "rate_limited" | "unavailable" | "forbidden" | "invalid_response";

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly retryAfterMs: number | undefined;

  constructor(kind: ProviderErrorKind, message: string, retryAfterMs?: number) {
    super(message);
    this.name = "ProviderError";
    this.kind = kind;
    this.retryAfterMs = retryAfterMs;
  }
}

/** Parses Retry-After (seconds or HTTP date) into milliseconds, capped at one hour. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now;
  if (!Number.isFinite(ms) || ms < 0) return undefined;
  return Math.min(ms, 3_600_000);
}

export interface FetchJsonOptions {
  allowedHosts: readonly string[];
  method?: "GET" | "POST";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  signal?: AbortSignal;
  fetch?: typeof fetch;
}

export const DEFAULT_PROVIDER_TIMEOUT_MS = 10_000;
export const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

export async function fetchJson(url: string, options: FetchJsonOptions): Promise<unknown> {
  const target = new URL(url);
  if (target.protocol !== "https:" || !options.allowedHosts.includes(target.hostname)) {
    throw new ProviderError("forbidden", `Host not allowed: ${target.hostname}`);
  }

  const timeout = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_PROVIDER_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const fetchImpl = options.fetch ?? fetch;

  let response: Response;
  try {
    response = await fetchImpl(target, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      redirect: "error",
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (timeout.aborted) throw new ProviderError("unavailable", "Provider timed out");
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ProviderError("unavailable", "Provider unreachable");
  }

  if (response.status === 429) {
    await response.body?.cancel();
    throw new ProviderError("rate_limited", "429", parseRetryAfter(response.headers.get("retry-after")));
  }
  if (response.status === 401 || response.status === 403) {
    await response.body?.cancel();
    throw new ProviderError("forbidden", String(response.status));
  }
  if (response.status >= 500) {
    await response.body?.cancel();
    throw new ProviderError("unavailable", String(response.status));
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ProviderError("invalid_response", String(response.status));
  }

  const limit = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > limit) {
    await response.body?.cancel();
    throw new ProviderError("invalid_response", "Response too large");
  }
  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > limit)
    throw new ProviderError("invalid_response", "Response too large");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ProviderError("invalid_response", "Malformed JSON");
  }
}
