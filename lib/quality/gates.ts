import type { RenderManifest } from "@/lib/rendering/manifest";
import type { TemplateSpec } from "@/lib/rendering/template";

/**
 * Quality gates (MASTER_PLAN §4 "Render and quality gates", Phase 6). Pure and deterministic.
 * DOM comparison of rendered text is authoritative (OCR would only ever be advisory). Hard
 * failures block approval eligibility and cannot be overridden; soft flags need an editor's
 * evidence; fixable layout failures earn at most two re-renders.
 */
export const CHECKER_VERSION = "quality@1";
export const MAX_RERENDERS = 2;
export const MAX_UPSCALE = 1.25;

export type HardGate =
  | "dimensions"
  | "network_requests"
  | "quote_text_mismatch"
  | "attribution_mismatch"
  | "quote_overflow"
  | "attribution_overflow"
  | "text_out_of_bounds"
  | "text_collision"
  | "missing_glyphs"
  | "contrast_below_minimum"
  | "upscale_beyond_limit"
  | "quote_not_eligible"
  | "rights_not_eligible"
  | "duplicate_quote"
  | "artwork_recently_used"
  | "match_not_passed";

export type SoftFlag =
  "weak_pairing" | "text_panel_variant" | "quote_at_floor_size" | "rights_evidence_stale";

/** Failures a different layout can fix (§4: up to two rerenders for fixable contrast or overflow). */
export const FIXABLE: ReadonlySet<HardGate> = new Set(["contrast_below_minimum", "quote_overflow"]);
const OVERFLOW_CONSEQUENCES: ReadonlySet<HardGate> = new Set(["text_out_of_bounds", "text_collision"]);

export interface QualityInput {
  manifest: RenderManifest;
  template: TemplateSpec;
  /** The verified display text and attribution the poster must show exactly. */
  expected: { displayText: string; attribution: string };
  quote: { eligible: boolean; normalizedHash: string };
  license: { eligibility: string; licenseCode: string; checkedAt: string };
  match: { passed: boolean; semantic: number; total: number };
  /** Destination history (§4.4): quote fingerprints already published, days since each artwork was used. */
  history: { publishedQuoteHashes: ReadonlySet<string>; artworkDaysAgo: number | null };
  policy: { cooldownDays: number; rightsMaxAgeDays: number };
  now?: Date;
}

export interface GateResult {
  gate: HardGate | SoftFlag;
  passed: boolean;
  detail: string;
}

export interface QualityReport {
  checkerVersion: string;
  posterSha256: string;
  verdict: "eligible" | "review" | "blocked";
  hardFailures: HardGate[];
  softFlags: SoftFlag[];
  /** True when every hard failure is fixable by another layout. */
  fixable: boolean;
  results: GateResult[];
  metrics: {
    measuredContrast: number;
    quoteFontPx: number;
    attributionFontPx: number;
    upscale: number;
    missingGlyphs: number;
    networkRequests: number;
  };
}

const nfc = (s: string) => s.normalize("NFC");

type Rect = { x: number; y: number; width: number; height: number };

function inside(box: Rect, region: Rect, tolerance = 1): boolean {
  return (
    box.x >= region.x - tolerance &&
    box.y >= region.y - tolerance &&
    box.x + box.width <= region.x + region.width + tolerance &&
    box.y + box.height <= region.y + region.height + tolerance
  );
}

function regionsWithinSafeArea(regions: { quote: Rect; attribution: Rect }, safe: Rect): boolean {
  return inside(regions.quote, safe, 0) && inside(regions.attribution, safe, 0);
}

function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export function evaluatePoster(input: QualityInput): QualityReport {
  const { manifest: m, template: t } = input;
  const results: GateResult[] = [];
  const hard = (gate: HardGate, passed: boolean, detail: string) => results.push({ gate, passed, detail });
  const soft = (gate: SoftFlag, passed: boolean, detail: string) => results.push({ gate, passed, detail });

  hard(
    "dimensions",
    m.output.width === t.size.width && m.output.height === t.size.height,
    `${m.output.width}×${m.output.height}, template ${t.size.width}×${t.size.height}`,
  );
  hard("network_requests", m.networkRequests === 0, `${m.networkRequests} request(s) during render`);
  hard(
    "quote_text_mismatch",
    nfc(m.text.quote) === nfc(input.expected.displayText),
    "Rendered text compared with the verified display text (NFC only).",
  );
  hard(
    "attribution_mismatch",
    nfc(m.text.attribution) === nfc(input.expected.attribution),
    "Rendered attribution compared with the verified citation.",
  );
  hard("quote_overflow", !m.layout.quoteOverflow, `Quotation at ${m.layout.quoteFontPx} px`);
  hard(
    "attribution_overflow",
    !m.layout.attributionOverflow,
    `Attribution at ${m.layout.attributionFontPx} px`,
  );

  const safe = {
    x: t.safeArea,
    y: t.safeArea,
    width: t.size.width - 2 * t.safeArea,
    height: t.size.height - 2 * t.safeArea,
  };
  const boxesInside =
    inside(m.boxes.quote, m.regions.quote) &&
    inside(m.boxes.attribution, m.regions.attribution) &&
    regionsWithinSafeArea(m.regions, safe) &&
    inside(m.boxes.quote, safe) &&
    inside(m.boxes.attribution, safe) &&
    (m.boxes.watermark === null || inside(m.boxes.watermark, safe));
  hard("text_out_of_bounds", boxesInside, "Every text box within its region and the safe area.");
  const collision =
    intersects(m.boxes.quote, m.boxes.attribution) ||
    (m.boxes.watermark !== null &&
      (intersects(m.boxes.watermark, m.boxes.quote) || intersects(m.boxes.watermark, m.boxes.attribution)));
  hard("text_collision", !collision, "Quotation, attribution and watermark do not overlap.");
  hard(
    "missing_glyphs",
    m.missingGlyphs.length === 0,
    m.missingGlyphs.length ? `Missing: ${m.missingGlyphs.join(" ")}` : "All glyphs covered.",
  );
  hard(
    "contrast_below_minimum",
    m.layout.measuredContrast >= t.minContrast,
    `${m.layout.measuredContrast}:1 measured, ${t.minContrast}:1 required`,
  );
  hard("upscale_beyond_limit", m.layout.upscale <= MAX_UPSCALE, `${m.layout.upscale}× upscale`);

  // Semantic, rights and duplicate gates rerun against current state (§4).
  hard(
    "quote_not_eligible",
    input.quote.eligible,
    "The quotation's current verification is exact, cited and reuse-cleared.",
  );
  hard(
    "rights_not_eligible",
    input.license.eligibility === "eligible" &&
      ["public-domain", "CC0-1.0"].includes(input.license.licenseCode),
    `License ${input.license.licenseCode}, ${input.license.eligibility}`,
  );
  hard(
    "match_not_passed",
    input.match.passed,
    `Match total ${input.match.total}, semantic ${input.match.semantic}`,
  );
  hard(
    "duplicate_quote",
    !input.history.publishedQuoteHashes.has(input.quote.normalizedHash),
    "The quotation has not been published to this destination.",
  );
  hard(
    "artwork_recently_used",
    input.history.artworkDaysAgo === null || input.history.artworkDaysAgo >= input.policy.cooldownDays,
    input.history.artworkDaysAgo === null
      ? "Artwork not used at this destination."
      : `Used ${input.history.artworkDaysAgo} day(s) ago`,
  );

  soft(
    "weak_pairing",
    input.match.semantic >= 85,
    `Semantic score ${input.match.semantic}; strong pairings score 85 or more.`,
  );
  soft(
    "text_panel_variant",
    m.layout.variant !== "panel",
    "Text set on a panel because the art could not reach contrast.",
  );
  soft(
    "quote_at_floor_size",
    m.layout.quoteFontPx > t.typography.quote.floorPx,
    `Quotation at ${m.layout.quoteFontPx} px`,
  );
  const ageDays =
    ((input.now ?? new Date()).getTime() - new Date(input.license.checkedAt).getTime()) / 86_400_000;
  soft(
    "rights_evidence_stale",
    ageDays <= input.policy.rightsMaxAgeDays,
    `Rights checked ${Math.floor(ageDays)} day(s) ago`,
  );

  const hardFailures = results.filter((r) => !r.passed && !isSoft(r.gate)).map((r) => r.gate as HardGate);
  const softFlags = results.filter((r) => !r.passed && isSoft(r.gate)).map((r) => r.gate as SoftFlag);
  // Overflowing text also breaks bounds and may collide; those resolve with the overflow.
  const overflowing = hardFailures.includes("quote_overflow");
  const fixable =
    hardFailures.length > 0 &&
    hardFailures.every((g) => FIXABLE.has(g) || (overflowing && OVERFLOW_CONSEQUENCES.has(g)));

  return {
    checkerVersion: CHECKER_VERSION,
    posterSha256: m.output.sha256,
    verdict: hardFailures.length > 0 ? "blocked" : softFlags.length > 0 ? "review" : "eligible",
    hardFailures,
    softFlags,
    fixable,
    results,
    metrics: {
      measuredContrast: m.layout.measuredContrast,
      quoteFontPx: m.layout.quoteFontPx,
      attributionFontPx: m.layout.attributionFontPx,
      upscale: m.layout.upscale,
      missingGlyphs: m.missingGlyphs.length,
      networkRequests: m.networkRequests,
    },
  };
}

const SOFT: ReadonlySet<string> = new Set<SoftFlag>([
  "weak_pairing",
  "text_panel_variant",
  "quote_at_floor_size",
  "rights_evidence_stale",
]);
export const isSoft = (gate: string): gate is SoftFlag => SOFT.has(gate);

export interface LayoutAdjustments {
  forcePanel?: boolean;
  expandQuote?: boolean;
}

/**
 * Bounded regeneration (§4): a blocked report whose failures are all fixable earns another layout,
 * at most MAX_RERENDERS times. Anything else, or exhaustion, ends in review or a block.
 */
export function nextStep(
  report: QualityReport,
  attempt: number,
):
  | { action: "accept" }
  | { action: "review" }
  | { action: "rerender"; adjustments: LayoutAdjustments }
  | { action: "block"; reason: string } {
  if (report.verdict === "eligible") return { action: "accept" };
  if (report.verdict === "review") return { action: "review" };
  if (!report.fixable) return { action: "block", reason: report.hardFailures.join(",") };
  if (attempt >= MAX_RERENDERS) return { action: "block", reason: "rerender_budget_exhausted" };
  return {
    action: "rerender",
    adjustments: {
      ...(report.hardFailures.includes("contrast_below_minimum") ? { forcePanel: true } : {}),
      ...(report.hardFailures.includes("quote_overflow") ? { expandQuote: true } : {}),
    },
  };
}

/**
 * Editorial resolution (§4): soft flags may be resolved with evidence; hard failures never. Returns
 * the effective verdict after resolutions.
 */
export function resolveFlags(
  report: QualityReport,
  resolutions: { flag: string; evidence: string }[],
): { verdict: QualityReport["verdict"]; unresolved: SoftFlag[]; rejected: string[] } {
  const rejected = resolutions
    .filter((r) => !isSoft(r.flag) || r.evidence.trim().length < 10)
    .map((r) => r.flag);
  const resolved = new Set(
    resolutions.filter((r) => isSoft(r.flag) && r.evidence.trim().length >= 10).map((r) => r.flag),
  );
  const unresolved = report.softFlags.filter((f) => !resolved.has(f));
  const verdict = report.hardFailures.length > 0 ? "blocked" : unresolved.length > 0 ? "review" : "eligible";
  return { verdict, unresolved, rejected };
}
