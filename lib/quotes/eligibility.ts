/**
 * Automatic-selection eligibility (MASTER_PLAN §4.3). Mirrors the block reasons computed by the
 * public.quotation_overview view; the integration suite checks both agree on every fixture.
 * Only exact, reuse-cleared, fully cited, current quotations are eligible.
 */
export const BLOCK_REASONS = {
  retired: "Retired",
  superseded: "Replaced by a newer revision",
  source_disabled: "Source disabled",
  unverified: "Not verified",
  status_verified_edited: "Wording differs from the edition",
  status_paraphrase: "Paraphrase",
  status_unverified: "Could not be verified",
  status_misattributed: "Misattributed",
  status_disputed: "Disputed",
  reuse_pending: "Reuse permission pending",
  reuse_restricted: "Reuse restricted",
  reuse_unknown: "Reuse permission unknown",
  missing_locator: "No page or section",
  unknown_edition: "Edition unknown",
  author_unconfirmed: "Author not confirmed",
  derivative_rights_review: "Translation or modernization needs rights review",
} as const;

export type BlockReason = keyof typeof BLOCK_REASONS;

export interface EligibilityInput {
  retired: boolean;
  retiredReason?: string | null;
  superseded: boolean;
  sourceEnabled: boolean;
  verification: null | {
    status: string;
    reuseStatus: string;
    citation: {
      locator?: string | null;
      edition?: { title?: string | null; translation?: boolean; modernized?: boolean } | null;
      authorConfirmed?: boolean;
      derivativeRightsCleared?: boolean;
    };
  };
}

export function blockReasons(input: EligibilityInput): string[] {
  const reasons: string[] = [];
  if (input.retired && input.retiredReason !== "superseded") reasons.push("retired");
  if (input.superseded) reasons.push("superseded");
  if (!input.sourceEnabled) reasons.push("source_disabled");

  const v = input.verification;
  if (v === null) {
    reasons.push("unverified");
    return reasons;
  }
  if (v.status !== "verified_exact") reasons.push(`status_${v.status}`);
  if (v.reuseStatus !== "cleared") reasons.push(`reuse_${v.reuseStatus}`);
  if (!v.citation.locator?.trim()) reasons.push("missing_locator");
  if (!v.citation.edition?.title?.trim()) reasons.push("unknown_edition");
  if (v.citation.authorConfirmed !== true) reasons.push("author_unconfirmed");
  if (
    (v.citation.edition?.translation || v.citation.edition?.modernized) &&
    v.citation.derivativeRightsCleared !== true
  ) {
    reasons.push("derivative_rights_review");
  }
  return reasons;
}

export function reasonLabel(code: string): string {
  return BLOCK_REASONS[code as BlockReason] ?? code;
}
