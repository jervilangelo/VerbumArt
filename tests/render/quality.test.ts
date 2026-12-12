import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { QualityInput } from "@/lib/quality/gates";
import { FIXTURE_SQUARE_V1 } from "@/lib/rendering/template";

import { renderWithGates } from "../../workers/quality/pipeline";
import { launchRenderer, renderPoster, type RenderJob } from "../../workers/render/renderer";

import { IMAGES } from "../../workers/lib/synthetic-images";

/** Phase 6 gates on real renders, including bounded regeneration through the renderer. */

const ATTRIBUTION = "Ada Penhallow, The Lamp and the Road";
const SENTENCE = "The lamp kept faithfully through the long night outlasts the brightest fire. ";

function job(displayText: string): RenderJob {
  return {
    template: FIXTURE_SQUARE_V1,
    displayText,
    attribution: ATTRIBUTION,
    watermark: { text: "Fixture Press", position: "bottom-right" },
    palette: { ink: "#201D18", paper: "#F3ECDD" },
    image: { bytes: IMAGES.dark(), mime: "image/png" },
  };
}

function context(displayText: string): Omit<QualityInput, "manifest" | "template"> {
  return {
    expected: { displayText, attribution: ATTRIBUTION },
    quote: { eligible: true, normalizedHash: "c".repeat(64) },
    license: { eligibility: "eligible", licenseCode: "public-domain", checkedAt: new Date().toISOString() },
    match: { passed: true, semantic: 90, total: 88 },
    history: { publishedQuoteHashes: new Set(), artworkDaysAgo: null },
    policy: { cooldownDays: 30, rightsMaxAgeDays: 30 },
  };
}

let browser: Browser;
beforeAll(async () => {
  browser = await launchRenderer();
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

describe("gates on real renders", () => {
  it("a clean poster is eligible on the first attempt", async () => {
    const text = "A small lamp, kept faithfully, will outlast the brightest bonfire.";
    const result = await renderWithGates(browser, job(text), context(text));
    expect(result.outcome).toBe("eligible");
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]!.report.hardFailures).toEqual([]);
  });

  it("fixes an overflow by expanding the quotation region on a rerender", async () => {
    // Find the shortest text that overflows the base region at the 36 px floor.
    let text = "";
    for (let n = 8; n <= 20; n += 1) {
      const candidate = SENTENCE.repeat(n).trim();
      const { manifest } = await renderPoster(browser, job(candidate));
      if (manifest.layout.quoteOverflow) {
        text = candidate;
        break;
      }
    }
    expect(text).not.toBe("");
    const result = await renderWithGates(browser, job(text), context(text));
    expect(result.attempts[0]!.report.hardFailures).toContain("quote_overflow");
    expect(result.attempts[1]!.adjustments).toEqual({ expandQuote: true });
    expect(result.attempts[1]!.report.hardFailures).toEqual([]);
    expect(result.outcome).not.toBe("blocked");
  }, 120_000);

  it("stops after two rerenders when layout cannot fix it", async () => {
    const text = SENTENCE.repeat(30).trim();
    const result = await renderWithGates(browser, job(text), context(text));
    expect(result.attempts.map((a) => a.attempt)).toEqual([0, 1, 2]);
    expect(result.outcome).toBe("blocked");
    expect(result.reason).toBe("rerender_budget_exhausted");
    expect(result.attempts.every((a) => a.manifest.text.quote === text)).toBe(true);
  }, 120_000);

  it("forcing the text panel keeps contrast above the minimum", async () => {
    const { manifest } = await renderPoster(browser, {
      ...job("Hope keeps watch."),
      image: { bytes: IMAGES.busy(), mime: "image/png" },
      adjustments: { forcePanel: true },
    });
    expect(manifest.layout.variant).toBe("panel");
    expect(manifest.adjustments).toEqual({ forcePanel: true, expandQuote: false });
    expect(manifest.layout.measuredContrast).toBeGreaterThanOrEqual(4.5);
  });
});
