import { mkdirSync, writeFileSync } from "node:fs";

import { afterAll, describe, expect, it } from "vitest";

import {
  MAX_RERENDERS,
  evaluatePoster,
  nextStep,
  resolveFlags,
  type QualityInput,
  type QualityReport,
} from "@/lib/quality/gates";
import type { RenderManifest } from "@/lib/rendering/manifest";
import { FIXTURE_SQUARE_V1 } from "@/lib/rendering/template";

/**
 * Phase 6 fault-injection fixtures (MASTER_PLAN §11): clipping, mismatch, wrong attribution, low
 * contrast, invalid rights, duplicate and poor pairing. Each produces a report; QUALITY_REPORT_DIR
 * writes them to disk (CI uploads them as an artifact).
 */

const TEXT = "A small lamp, kept faithfully, will outlast the brightest bonfire.";
const ATTRIBUTION = "Ada Penhallow, The Lamp and the Road";
const SHA = "a".repeat(64);

function manifest(overrides: Partial<RenderManifest["layout"]> = {}): RenderManifest {
  return {
    schemaVersion: 1,
    renderer: { version: "renderer@1", playwright: "1.65.2", browser: "test" },
    template: { id: "fixture-square", revision: 1 },
    size: { width: 1080, height: 1080 },
    inputs: {
      displayText: TEXT,
      attribution: ATTRIBUTION,
      watermark: "Fixture Press",
      imageSha256: "b".repeat(64),
      imageSize: { width: 1400, height: 1400 },
      crop: { x: 0, y: 0, size: 1400 },
      palette: { ink: "#201D18", paper: "#F3ECDD" },
    },
    fonts: [],
    layout: {
      variant: "overlay",
      textColor: "#F3ECDD",
      overlayColor: "#201D18",
      overlayOpacity: 0,
      measuredContrast: 11.86,
      quoteFontPx: 64,
      attributionFontPx: 30,
      quoteOverflow: false,
      attributionOverflow: false,
      upscale: 0.771,
      ...overrides,
    },
    adjustments: { forcePanel: false, expandQuote: false },
    regions: { quote: FIXTURE_SQUARE_V1.regions.quote, attribution: FIXTURE_SQUARE_V1.regions.attribution },
    boxes: {
      quote: { x: 216, y: 357, width: 648, height: 220 },
      attribution: { x: 284, y: 812, width: 512, height: 39 },
      watermark: { x: 903, y: 991, width: 117, height: 29 },
    },
    text: { quote: TEXT, attribution: ATTRIBUTION },
    missingGlyphs: [],
    networkRequests: 0,
    status: "ok",
    warnings: [],
    output: { sha256: SHA, bytes: 500_000, width: 1080, height: 1080 },
  };
}

function input(overrides: Partial<QualityInput> = {}): QualityInput {
  return {
    manifest: manifest(),
    template: FIXTURE_SQUARE_V1,
    expected: { displayText: TEXT, attribution: ATTRIBUTION },
    quote: { eligible: true, normalizedHash: "c".repeat(64) },
    license: { eligibility: "eligible", licenseCode: "public-domain", checkedAt: "2026-12-10T00:00:00Z" },
    match: { passed: true, semantic: 90, total: 88 },
    history: { publishedQuoteHashes: new Set(), artworkDaysAgo: null },
    policy: { cooldownDays: 30, rightsMaxAgeDays: 30 },
    now: new Date("2026-12-12T00:00:00Z"),
    ...overrides,
  };
}

const FIXTURES: Record<
  string,
  { input: QualityInput; verdict: QualityReport["verdict"]; hard?: string[]; soft?: string[] }
> = {
  clean: { input: input(), verdict: "eligible" },
  clipping: {
    input: input({
      manifest: {
        ...manifest({ quoteOverflow: true, quoteFontPx: 36 }),
        boxes: { ...manifest().boxes, quote: { x: 108, y: 120, width: 864, height: 700 } },
      },
    }),
    verdict: "blocked",
    hard: ["quote_overflow", "text_out_of_bounds", "text_collision"],
    soft: ["quote_at_floor_size"],
  },
  "text-mismatch": {
    input: input({
      manifest: { ...manifest(), text: { quote: TEXT.replace("bonfire", "fire"), attribution: ATTRIBUTION } },
    }),
    verdict: "blocked",
    hard: ["quote_text_mismatch"],
  },
  "punctuation-mismatch": {
    input: input({
      manifest: { ...manifest(), text: { quote: TEXT.replace(",", ""), attribution: ATTRIBUTION } },
    }),
    verdict: "blocked",
    hard: ["quote_text_mismatch"],
  },
  "wrong-attribution": {
    input: input({
      manifest: { ...manifest(), text: { quote: TEXT, attribution: "J. Penhallow, The Lamp and the Road" } },
    }),
    verdict: "blocked",
    hard: ["attribution_mismatch"],
  },
  "low-contrast": {
    input: input({ manifest: manifest({ measuredContrast: 3.1 }) }),
    verdict: "blocked",
    hard: ["contrast_below_minimum"],
  },
  "invalid-rights": {
    input: input({
      license: { eligibility: "blocked", licenseCode: "restricted", checkedAt: "2026-12-10T00:00:00Z" },
    }),
    verdict: "blocked",
    hard: ["rights_not_eligible"],
  },
  "duplicate-quote": {
    input: input({ history: { publishedQuoteHashes: new Set(["c".repeat(64)]), artworkDaysAgo: null } }),
    verdict: "blocked",
    hard: ["duplicate_quote"],
  },
  "recent-artwork": {
    input: input({ history: { publishedQuoteHashes: new Set(), artworkDaysAgo: 12 } }),
    verdict: "blocked",
    hard: ["artwork_recently_used"],
  },
  "poor-pairing": {
    input: input({ match: { passed: true, semantic: 76, total: 79 } }),
    verdict: "review",
    soft: ["weak_pairing"],
  },
  "failed-pairing": {
    input: input({ match: { passed: false, semantic: 40, total: 55 } }),
    verdict: "blocked",
    hard: ["match_not_passed"],
    soft: ["weak_pairing"],
  },
  "quote-no-longer-eligible": {
    input: input({ quote: { eligible: false, normalizedHash: "c".repeat(64) } }),
    verdict: "blocked",
    hard: ["quote_not_eligible"],
  },
  "missing-glyphs": {
    input: input({ manifest: { ...manifest(), missingGlyphs: ["希"] } }),
    verdict: "blocked",
    hard: ["missing_glyphs"],
  },
  "network-touched": {
    input: input({ manifest: { ...manifest(), networkRequests: 1 } }),
    verdict: "blocked",
    hard: ["network_requests"],
  },
  upscaled: {
    input: input({ manifest: manifest({ upscale: 1.8 }) }),
    verdict: "blocked",
    hard: ["upscale_beyond_limit"],
  },
  "panel-and-floor": {
    input: input({ manifest: manifest({ variant: "panel", quoteFontPx: 36 }) }),
    verdict: "review",
    soft: ["text_panel_variant", "quote_at_floor_size"],
  },
  "stale-rights": {
    input: input({
      license: { eligibility: "eligible", licenseCode: "CC0-1.0", checkedAt: "2026-10-01T00:00:00Z" },
    }),
    verdict: "review",
    soft: ["rights_evidence_stale"],
  },
};

const reports = new Map<string, QualityReport>();
afterAll(() => {
  const dir = process.env.QUALITY_REPORT_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  for (const [name, report] of reports)
    writeFileSync(`${dir}/${name}.json`, `${JSON.stringify(report, null, 2)}\n`);
});

describe("fault-injection fixtures", () => {
  it.each(Object.entries(FIXTURES))("%s", (name, fixture) => {
    const report = evaluatePoster(fixture.input);
    reports.set(name, report);
    expect(report.verdict).toBe(fixture.verdict);
    expect(report.hardFailures).toEqual(fixture.hard ?? []);
    expect(report.softFlags).toEqual(fixture.soft ?? []);
    expect(report.posterSha256).toBe(SHA);
    expect(report.results.length).toBe(20);
  });

  it("every hard failure blocks approval eligibility", () => {
    for (const [name, fixture] of Object.entries(FIXTURES)) {
      const report = evaluatePoster(fixture.input);
      if (report.hardFailures.length > 0) expect(report.verdict, name).toBe("blocked");
    }
  });
});

describe("bounded regeneration", () => {
  it("offers a rerender only for fixable failures, at most twice", () => {
    const contrast = evaluatePoster(FIXTURES["low-contrast"]!.input);
    expect(contrast.fixable).toBe(true);
    expect(nextStep(contrast, 0)).toEqual({ action: "rerender", adjustments: { forcePanel: true } });
    expect(nextStep(contrast, MAX_RERENDERS - 1)).toMatchObject({ action: "rerender" });
    expect(nextStep(contrast, MAX_RERENDERS)).toEqual({
      action: "block",
      reason: "rerender_budget_exhausted",
    });

    const clipping = evaluatePoster(FIXTURES.clipping!.input);
    expect(clipping.fixable).toBe(true); // bounds and collision follow from the overflow
    expect(nextStep(clipping, 0)).toEqual({ action: "rerender", adjustments: { expandQuote: true } });
    const outOfBoundsAlone = evaluatePoster(
      input({
        manifest: {
          ...manifest(),
          boxes: { ...manifest().boxes, quote: { x: 10, y: 10, width: 100, height: 100 } },
        },
      }),
    );
    expect(outOfBoundsAlone.fixable).toBe(false);
    const overflow = evaluatePoster(input({ manifest: manifest({ quoteOverflow: true, quoteFontPx: 36 }) }));
    expect(nextStep(overflow, 0)).toEqual({ action: "rerender", adjustments: { expandQuote: true } });
  });

  it("never rerenders failures layout cannot fix", () => {
    for (const name of [
      "text-mismatch",
      "wrong-attribution",
      "invalid-rights",
      "duplicate-quote",
      "failed-pairing",
    ]) {
      const report = evaluatePoster(FIXTURES[name]!.input);
      expect(report.fixable, name).toBe(false);
      expect(nextStep(report, 0).action, name).toBe("block");
    }
    const mixed = evaluatePoster(
      input({
        manifest: manifest({ measuredContrast: 3 }),
        license: { eligibility: "blocked", licenseCode: "restricted", checkedAt: "2026-12-10T00:00:00Z" },
      }),
    );
    expect(nextStep(mixed, 0).action).toBe("block");
  });

  it("accepts eligible posters and sends soft flags to review", () => {
    expect(nextStep(evaluatePoster(FIXTURES.clean!.input), 0)).toEqual({ action: "accept" });
    expect(nextStep(evaluatePoster(FIXTURES["poor-pairing"]!.input), 0)).toEqual({ action: "review" });
  });
});

describe("editorial overrides", () => {
  it("cannot bypass hard gates", () => {
    const report = evaluatePoster(FIXTURES["invalid-rights"]!.input);
    const result = resolveFlags(report, [
      { flag: "rights_not_eligible", evidence: "The editor believes it is fine." },
    ]);
    expect(result.verdict).toBe("blocked");
    expect(result.rejected).toEqual(["rights_not_eligible"]);
  });

  it("resolves soft flags only with evidence", () => {
    const report = evaluatePoster(FIXTURES["panel-and-floor"]!.input);
    expect(resolveFlags(report, [{ flag: "text_panel_variant", evidence: "ok" }])).toMatchObject({
      verdict: "review",
      rejected: ["text_panel_variant"],
    });
    expect(
      resolveFlags(report, [{ flag: "text_panel_variant", evidence: "Panel reads well on this painting." }]),
    ).toMatchObject({
      verdict: "review",
      unresolved: ["quote_at_floor_size"],
    });
    expect(
      resolveFlags(report, [
        { flag: "text_panel_variant", evidence: "Panel reads well on this painting." },
        { flag: "quote_at_floor_size", evidence: "Long verse; 36 px is legible on phones." },
      ]).verdict,
    ).toBe("eligible");
  });
});
