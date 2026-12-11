import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  blend,
  contrastRatio,
  decideContrast,
  luminance,
  parseHex,
  type Rgb,
} from "@/lib/rendering/contrast";
import { buildPosterDocument, escapeHtml } from "@/lib/rendering/document";
import { FIXTURE_SQUARE_V1, templateSpecSchema } from "@/lib/rendering/template";

const PALETTE = { ink: "#201D18", paper: "#F3ECDD" };

describe("contrast", () => {
  it("computes WCAG luminance and ratios", () => {
    expect(luminance([255, 255, 255])).toBeCloseTo(1);
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21);
    expect(contrastRatio(parseHex(PALETTE.ink), parseHex(PALETTE.paper))).toBeGreaterThan(14);
  });

  it("blends overlays in sRGB", () => {
    expect(blend([200, 200, 200], [0, 0, 0], 0.5)).toEqual([100, 100, 100]);
  });

  it("uses no overlay when the art is already dark", () => {
    const dark: Rgb[] = Array.from({ length: 100 }, () => [20, 22, 24]);
    expect(decideContrast(dark, PALETTE, { maxOpacity: 0.7, step: 0.05, minContrast: 4.5 })).toMatchObject({
      variant: "overlay",
      textColor: PALETTE.paper,
      overlayOpacity: 0,
    });
  });

  it("adds the smallest overlay that reaches 4.5:1 on mixed art", () => {
    const mixed: Rgb[] = Array.from({ length: 100 }, (_, i) => (i % 2 ? [230, 230, 230] : [30, 30, 30]));
    const decision = decideContrast(mixed, PALETTE, { maxOpacity: 0.9, step: 0.05, minContrast: 4.5 });
    expect(decision.variant).toBe("overlay");
    expect(decision.overlayOpacity).toBeGreaterThan(0);
    expect(decision.measuredContrast).toBeGreaterThanOrEqual(4.5);
  });

  it("falls back to the text panel when the overlay limit is not enough", () => {
    const mixed: Rgb[] = Array.from({ length: 100 }, (_, i) => (i % 2 ? [250, 250, 250] : [10, 10, 10]));
    expect(decideContrast(mixed, PALETTE, { maxOpacity: 0.1, step: 0.05, minContrast: 4.5 })).toMatchObject({
      variant: "panel",
      textColor: PALETTE.ink,
    });
  });
});

describe("poster document", () => {
  const content = {
    displayText: `<script>alert("x")</script> & 'quotes'`,
    attribution: "A <b>B</b>",
    watermark: null,
    palette: PALETTE,
    image: { dataUrl: "data:image/png;base64,iVBORw0KGgo=", width: 1200, height: 1200 },
    crop: { x: 0, y: 0, size: 1200 },
  };

  it("escapes all content and contains no scripts or remote URLs", () => {
    const html = buildPosterDocument(FIXTURE_SQUARE_V1, content, "");
    expect(html).not.toContain("<script>");
    expect(html).toContain(escapeHtml(content.displayText));
    expect(html).not.toMatch(/https?:\/\//);
  });

  it("refuses remote images and unsafe colours", () => {
    expect(() =>
      buildPosterDocument(
        FIXTURE_SQUARE_V1,
        { ...content, image: { ...content.image, dataUrl: "https://evil.example/a.png" } },
        "",
      ),
    ).toThrow();
    expect(() =>
      buildPosterDocument(
        FIXTURE_SQUARE_V1,
        { ...content, palette: { ink: "red;}body{", paper: "#FFFFFF" } },
        "",
      ),
    ).toThrow();
  });
});

describe("templates", () => {
  it("the fixture template follows the pilot rules", () => {
    expect(FIXTURE_SQUARE_V1.size).toEqual({ width: 1080, height: 1080 });
    expect(FIXTURE_SQUARE_V1.safeArea).toBeGreaterThanOrEqual(54);
    expect(FIXTURE_SQUARE_V1.typography.quote).toMatchObject({ startPx: 64, floorPx: 36 });
    expect(FIXTURE_SQUARE_V1.typography.attribution.floorPx).toBe(24);
  });

  it("the database seeds exactly the same fixture template", () => {
    const sql = readFileSync("supabase/migrations/20261215000000_posters.sql", "utf8");
    const json = /select '(\{[\s\S]*?\})'::jsonb;/.exec(sql)?.[1];
    expect(templateSpecSchema.parse(JSON.parse(json!))).toEqual(FIXTURE_SQUARE_V1);
  });
});
