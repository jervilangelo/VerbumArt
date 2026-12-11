import { z } from "zod";

import { NEAR_DUPLICATE_THRESHOLD, fingerprintText, tokenSimilarity } from "./normalize";

/**
 * Verification rules (MASTER_PLAN §3 quote-verifier, §4.3). An editor records what the edition
 * says; the comparison, not the editor, decides between exact, edited and paraphrase.
 */
export const VERIFIER_VERSION = "manual-compare@1";

export const VERIFICATION_STATUSES = [
  "verified_exact",
  "verified_edited",
  "paraphrase",
  "unverified",
  "misattributed",
  "disputed",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const REUSE_STATUSES = ["cleared", "pending", "restricted", "unknown"] as const;
export type ReuseStatus = (typeof REUSE_STATUSES)[number];

export type Comparison = { result: "exact" | "edited" | "paraphrase"; similarity: number };

export function compareTexts(quotation: string, excerpt: string): Comparison {
  if (fingerprintText(quotation) === fingerprintText(excerpt)) return { result: "exact", similarity: 1 };
  const similarity = Math.round(tokenSimilarity(quotation, excerpt) * 1000) / 1000;
  return { result: similarity >= NEAR_DUPLICATE_THRESHOLD ? "edited" : "paraphrase", similarity };
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? undefined : v))
    .optional();

export const editionSchema = z.strictObject({
  title: z.string().trim().min(1, { error: "Name the edition you checked." }).max(300),
  publisher: optionalText(200),
  year: z.int().min(1000).max(2100).optional(),
  translator: optionalText(200),
  translation: z.boolean().default(false),
  modernized: z.boolean().default(false),
});

/** What an editor submits after checking a primary edition or trusted facsimile. */
export const verificationInput = z
  .strictObject({
    outcome: z.enum(["verified", "unverified", "misattributed", "disputed"]),
    excerpt: z.string().max(2000).optional(),
    edition: editionSchema.optional(),
    locator: optionalText(120),
    authorConfirmed: z.boolean().default(false),
    evidenceUrl: z
      .url({ protocol: /^https?$/ })
      .max(1024)
      .optional(),
    reuseStatus: z.enum(REUSE_STATUSES),
    reuseNote: optionalText(1000),
    derivativeRightsCleared: z.boolean().default(false),
    jurisdiction: optionalText(80),
    rationale: z.string().trim().min(1, { error: "Explain how you checked it." }).max(2000),
  })
  .superRefine((value, ctx) => {
    if (value.outcome !== "verified") return;
    if (!value.excerpt?.trim())
      ctx.addIssue({ code: "custom", path: ["excerpt"], message: "Paste the passage from the edition." });
    if (!value.edition)
      ctx.addIssue({ code: "custom", path: ["edition"], message: "Name the edition you checked." });
    if (!value.locator)
      ctx.addIssue({ code: "custom", path: ["locator"], message: "Give the page or section." });
  });

export type VerificationInput = z.infer<typeof verificationInput>;

export interface VerificationRecord {
  status: VerificationStatus;
  displayText: string | null;
  citation: Record<string, unknown>;
  evidence: Record<string, unknown>;
  reuseStatus: ReuseStatus;
  scope: Record<string, unknown>;
  verifierVersion: string;
  comparison: Comparison | null;
}

/** Turns an editor's evidence into the record the database stores. */
export function buildVerification(
  quote: { rawText: string; claimedAuthor: string; work: string | null },
  input: VerificationInput,
): VerificationRecord {
  const comparison = input.excerpt?.trim() ? compareTexts(quote.rawText, input.excerpt) : null;

  let status: VerificationStatus;
  if (input.outcome === "verified") {
    status =
      comparison?.result === "exact"
        ? "verified_exact"
        : comparison?.result === "edited"
          ? "verified_edited"
          : "paraphrase";
  } else {
    status = input.outcome;
  }

  // Display text is the edition's wording, line breaks and ellipses preserved (§4.2).
  const displayText =
    status === "verified_exact" || status === "verified_edited" ? (input.excerpt ?? null) : null;

  return {
    status,
    displayText,
    citation: {
      author: quote.claimedAuthor,
      authorConfirmed: input.authorConfirmed,
      work: quote.work,
      ...(input.edition ? { edition: input.edition } : {}),
      ...(input.locator ? { locator: input.locator } : {}),
      derivativeRightsCleared: input.derivativeRightsCleared,
    },
    evidence: {
      ...(input.excerpt ? { excerpt: input.excerpt } : {}),
      ...(input.evidenceUrl ? { evidenceUrl: input.evidenceUrl } : {}),
      ...(comparison ? { comparison: { method: "fingerprint+token-dice", ...comparison } } : {}),
      rationale: input.rationale,
    },
    reuseStatus: input.reuseStatus,
    scope: {
      ...(input.jurisdiction ? { jurisdiction: input.jurisdiction } : {}),
      ...(input.reuseNote ? { note: input.reuseNote } : {}),
    },
    verifierVersion: VERIFIER_VERSION,
    comparison,
  };
}
