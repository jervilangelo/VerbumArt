import { ProviderError, type DiscoveryPage, type DiscoveryQuery, type QuoteProvider } from "./types";

/**
 * Serves a fixed list of candidates, paged by an opaque offset cursor. Used for tests and local
 * development, and as the reference implementation of the contract. It can simulate failures.
 */
export class FixtureQuoteProvider implements QuoteProvider {
  readonly adapter = "fixture";

  constructor(
    private readonly candidates: readonly unknown[],
    private readonly options: { fail?: "rate_limited" | "unavailable" | "hang"; retryAfterMs?: number } = {},
  ) {}

  async discover(query: DiscoveryQuery, signal: AbortSignal): Promise<DiscoveryPage> {
    if (this.options.fail === "hang") {
      await new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    }
    if (this.options.fail === "rate_limited") {
      throw new ProviderError("rate_limited", "429 Too Many Requests", this.options.retryAfterMs ?? 60_000);
    }
    if (this.options.fail === "unavailable")
      throw new ProviderError("unavailable", "503 Service Unavailable");

    const offset = query.cursor
      ? Number.parseInt(Buffer.from(query.cursor, "base64url").toString("utf8"), 10)
      : 0;
    const start = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
    const matching = this.candidates.filter((candidate) => {
      if (query.topics.length === 0) return true;
      const topics = (candidate as { topics?: unknown }).topics;
      return Array.isArray(topics) && topics.some((t) => query.topics.includes(String(t)));
    });
    const page = matching.slice(start, start + query.count);
    const next = start + page.length;
    return {
      candidates: page,
      nextCursor: next < matching.length ? Buffer.from(String(next), "utf8").toString("base64url") : null,
    };
  }
}
