import { z } from "zod";

/**
 * QuoteProvider contract (MASTER_PLAN §3 quote-researcher). Providers emit candidates; they never
 * write to the database or decide eligibility. Everything a provider returns is untrusted data.
 */

export const quoteCandidateSchema = z.strictObject({
  externalKey: z.string().trim().min(1).max(200),
  rawText: z
    .string()
    .min(1)
    .max(2000)
    .refine((v) => v.trim().length > 0, { error: "empty text" }),
  claimedAuthor: z.string().trim().min(1).max(160),
  work: z.string().trim().max(300).nullable().default(null),
  edition: z.string().trim().max(300).nullable().default(null),
  locator: z.string().trim().max(120).nullable().default(null),
  sourceUrl: z
    .url({ protocol: /^https?$/ })
    .max(1024)
    .nullable()
    .default(null),
  retrievedAt: z.iso.datetime({ offset: true }),
  language: z
    .string()
    .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)
    .default("en"),
  topics: z
    .array(z.string().regex(/^[a-z][a-z0-9 -]{0,39}$/))
    .max(10)
    .default([]),
});

export type QuoteCandidate = z.infer<typeof quoteCandidateSchema>;

export interface DiscoveryQuery {
  topics: string[];
  /** At most 24 candidates per request (§8 POST quotes/discover). */
  count: number;
  /** Opaque provider cursor (§3). */
  cursor: string | null;
}

export interface DiscoveryPage {
  candidates: unknown[];
  nextCursor: string | null;
}

export interface QuoteProvider {
  readonly adapter: string;
  discover(query: DiscoveryQuery, signal: AbortSignal): Promise<DiscoveryPage>;
}

export { ProviderError, parseRetryAfter, type ProviderErrorKind } from "@/lib/providers/http";
