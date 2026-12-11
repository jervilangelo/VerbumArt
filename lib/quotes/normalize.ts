import { createHash } from "node:crypto";

/**
 * Fingerprinting (MASTER_PLAN §4.2). Mirrors private.quote_fingerprint_text() and
 * private.author_key() in supabase/migrations; the integration suite asserts they agree.
 * For duplicate detection only: raw and display text are never rewritten.
 */

const SINGLE = /[‘’‚‛′]/g;
const DOUBLE = /[“”„‟″«»]/g;
const DASH = /[‐‑‒–—―−]/g;
const SPACE = /[     ]/g;
// PostgreSQL's \s in regexp_replace: space, \t, \n, \v, \f, \r.
const PG_WHITESPACE = /[ \t\n\v\f\r]+/g;

/** Trim the characters btrim(x, ' "''') removes: spaces, double and single quotes. */
function trimQuotes(value: string): string {
  return value.replace(/^[ "']+|[ "']+$/g, "");
}

export function fingerprintText(text: string): string {
  const folded = text
    .normalize("NFC")
    .replaceAll("…", "...")
    .replace(SINGLE, "'")
    .replace(DOUBLE, '"')
    .replace(DASH, "-")
    .replace(SPACE, " ")
    .replace(PG_WHITESPACE, " ");
  return trimQuotes(folded).toLowerCase();
}

export function fingerprint(text: string): string {
  return createHash("sha256").update(fingerprintText(text), "utf8").digest("hex");
}

export function authorKey(name: string): string {
  return name.normalize("NFC").replace(/[.,]/g, " ").replace(PG_WHITESPACE, " ").trim().toLowerCase();
}

/** Word tokens for near-duplicate detection: letters and digits, apostrophes kept inside words. */
export function tokens(text: string): string[] {
  return fingerprintText(text).match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [];
}

/**
 * Sørensen–Dice similarity over token multisets, 0–1. §4.2 sends pairs at 0.90 or above to
 * editorial review as near duplicates.
 */
export function tokenSimilarity(a: string, b: string): number {
  const left = tokens(a);
  const right = tokens(b);
  if (left.length === 0 && right.length === 0) return 1;
  const counts = new Map<string, number>();
  for (const token of left) counts.set(token, (counts.get(token) ?? 0) + 1);
  let shared = 0;
  for (const token of right) {
    const remaining = counts.get(token) ?? 0;
    if (remaining > 0) {
      shared += 1;
      counts.set(token, remaining - 1);
    }
  }
  return (2 * shared) / (left.length + right.length);
}

export const NEAR_DUPLICATE_THRESHOLD = 0.9;
