import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { FontMissingError, embedFonts } from "@/lib/rendering/fonts";
import { FIXTURE_SQUARE_V1, templateSpecSchema } from "@/lib/rendering/template";

import { RenderError, launchRenderer, renderPoster, type RenderJob } from "../../workers/render/renderer";

import { IMAGES, pngSize } from "../../workers/lib/synthetic-images";

/**
 * Phase 5 render fixtures (MASTER_PLAN §11): exact 1080 × 1080 PNGs for short and long
 * quotations, punctuation, accented glyphs, missing fonts and high/low contrast; identical pixels
 * across runs, no network calls, and rendered text matching the verified strings.
 *
 * Golden hashes (tests/render/golden.json) are compared only in the pinned Playwright container
 * (RENDER_GOLDEN=1); other machines rasterize fonts differently. RENDER_GOLDEN_UPDATE=1 rewrites them.
 */

const PALETTE = { ink: "#201D18", paper: "#F3ECDD" };
const GOLDEN_FILE = "tests/render/golden.json";
const OUT_DIR = process.env.RENDER_OUT_DIR;

function job(overrides: Partial<Omit<RenderJob, "image">> & { image?: Buffer }): RenderJob {
  const { image, ...rest } = overrides;
  return {
    template: FIXTURE_SQUARE_V1,
    displayText: "A small lamp, kept faithfully, will outlast the brightest bonfire.",
    attribution: "Ada Penhallow, The Lamp and the Road",
    watermark: { text: "Fixture Press", position: "bottom-right" },
    palette: PALETTE,
    image: { bytes: image ?? IMAGES.dark(), mime: "image/png" },
    ...rest,
  };
}

const FIXTURES: Record<string, () => RenderJob> = {
  "short-dark": () => job({}),
  "long-light": () =>
    job({
      image: IMAGES.light(),
      displayText:
        "The road is long, the night is cold, and the pilgrim who stumbles in the dark is still a pilgrim; for the lamp that is kept faithfully through the long watches of the night will outlast the brightest bonfire, and the morning will find the traveller still walking, still hoping, and still at home upon the road that runs toward home.",
    }),
  punctuation: () =>
    job({ displayText: "“Patience is not waiting — it is keeping watch…” ‘Always,’ she said." }),
  accents: () =>
    job({ displayText: "Zażółć gęślą jaźń; Příliš žluťoučký kůň; Ærøskøbing; İstanbul; naïve café." }),
  "line-breaks": () =>
    job({ displayText: "The road is long, the night is cold;\nThe lamp is small, but bright and bold." }),
  "busy-contrast": () => job({ image: IMAGES.busy() }),
  "wide-crop": () => job({ image: IMAGES.wide() }),
};

let browser: Browser;
const results = new Map<string, Awaited<ReturnType<typeof renderPoster>>>();

beforeAll(async () => {
  browser = await launchRenderer();
  for (const [name, make] of Object.entries(FIXTURES)) {
    const result = await renderPoster(browser, make());
    results.set(name, result);
    if (OUT_DIR) {
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(`${OUT_DIR}/${name}.png`, result.png);
      writeFileSync(`${OUT_DIR}/${name}.json`, JSON.stringify(result.manifest, null, 2));
    }
  }
}, 180_000);

afterAll(async () => {
  await browser?.close();
});

const get = (name: string) => results.get(name)!;

describe("fixture renders", () => {
  it.each(Object.keys(FIXTURES))("%s is an exact 1080 × 1080 PNG with no network requests", (name) => {
    const { png, manifest } = get(name);
    expect(pngSize(png)).toEqual({ width: 1080, height: 1080 });
    expect(manifest.output).toMatchObject({ width: 1080, height: 1080, bytes: png.byteLength });
    expect(manifest.networkRequests).toBe(0);
    expect(manifest.fonts.length).toBeGreaterThan(0);
  });

  it.each(Object.keys(FIXTURES))("%s renders the verified text exactly", (name) => {
    const { manifest } = get(name);
    const input = FIXTURES[name]!();
    expect(manifest.text.quote).toBe(input.displayText);
    expect(manifest.text.attribution).toBe(input.attribution);
    expect(manifest.warnings).not.toContain("quote_text_mismatch");
  });

  it.each(Object.keys(FIXTURES))("%s meets the contrast minimum and keeps typography in bounds", (name) => {
    const { layout } = get(name).manifest;
    expect(layout.measuredContrast).toBeGreaterThanOrEqual(4.5);
    expect(layout.quoteFontPx).toBeGreaterThanOrEqual(36);
    expect(layout.quoteFontPx).toBeLessThanOrEqual(64);
    expect(layout.attributionFontPx).toBeGreaterThanOrEqual(24);
  });

  it("keeps text inside its regions and the safe area", () => {
    for (const [name, { manifest }] of results) {
      const { quote, attribution } = manifest.boxes;
      for (const [box, region] of [
        [quote, FIXTURE_SQUARE_V1.regions.quote],
        [attribution, FIXTURE_SQUARE_V1.regions.attribution],
      ] as const) {
        expect(box.y, name).toBeGreaterThanOrEqual(region.y - 1);
        expect(box.y + box.height, name).toBeLessThanOrEqual(region.y + region.height + 1);
        expect(box.x, name).toBeGreaterThanOrEqual(54);
        expect(box.x + box.width, name).toBeLessThanOrEqual(1080 - 54);
      }
      expect(quote.y + quote.height, name).toBeLessThanOrEqual(attribution.y);
    }
  });

  it("short quotations use the starting size; long ones shrink without overflow", () => {
    expect(get("short-dark").manifest.layout.quoteFontPx).toBe(64);
    const long = get("long-light").manifest;
    expect(long.layout.quoteFontPx).toBeLessThan(64);
    expect(long.layout.quoteOverflow).toBe(false);
    expect(long.status).toBe("ok");
  });

  it("accented and punctuated text has every glyph", () => {
    expect(get("accents").manifest.missingGlyphs).toEqual([]);
    expect(get("punctuation").manifest.missingGlyphs).toEqual([]);
  });

  it("light art gets dark text; dark art gets light text", () => {
    expect(get("short-dark").manifest.layout.textColor).toBe(PALETTE.paper);
    expect(get("long-light").manifest.layout.textColor).toBe(PALETTE.ink);
  });

  it("busy art is darkened or panelled until text contrast is safe", () => {
    const { layout } = get("busy-contrast").manifest;
    expect(layout.variant === "panel" || layout.overlayOpacity > 0).toBe(true);
  });

  it("crops wide art to the centre without exceeding the upscale limit", () => {
    const { inputs, layout } = get("wide-crop").manifest;
    expect(inputs.crop).toEqual({ x: 700, y: 0, size: 1000 });
    expect(layout.upscale).toBeCloseTo(1.08, 2);
  });
});

describe("review conditions", () => {
  it("overlong text goes to review at the floor size and is never truncated", async () => {
    const text = "Hope keeps watch through every night. ".repeat(40).trim();
    const { manifest } = await renderPoster(browser, job({ displayText: text }));
    expect(manifest.layout.quoteOverflow).toBe(true);
    expect(manifest.layout.quoteFontPx).toBe(36);
    expect(manifest.text.quote).toBe(text);
    expect(manifest.status).toBe("review");
  });

  it("counts glyphs the licensed fonts do not cover", async () => {
    const { manifest } = await renderPoster(browser, job({ displayText: "希望 hope" }));
    expect(manifest.missingGlyphs).toEqual(["希", "望"]);
    expect(manifest.status).toBe("review");
  });

  it("flags sources that would need upscaling beyond 1.25×", async () => {
    const { manifest } = await renderPoster(browser, job({ image: IMAGES.small() }));
    expect(manifest.layout.upscale).toBe(1.8);
    expect(manifest.warnings).toContain("upscale_beyond_limit");
    expect(manifest.status).toBe("review");
  });

  it("renders hostile markup as inert text and makes no requests", async () => {
    const hostile = `<img src="https://evil.example/x.png" onerror="alert(1)"><script>fetch('https://evil.example')</script>`;
    const { manifest } = await renderPoster(browser, job({ displayText: hostile, attribution: "<b>x</b>" }));
    expect(manifest.text.quote).toBe(hostile);
    expect(manifest.text.attribution).toBe("<b>x</b>");
    expect(manifest.networkRequests).toBe(0);
  });

  it("refuses a crop outside the image", async () => {
    await expect(renderPoster(browser, job({ crop: { x: 900, y: 0, size: 1000 } }))).rejects.toBeInstanceOf(
      RenderError,
    );
  });
});

describe("fonts and templates", () => {
  it("fails clearly when a font is not installed", () => {
    expect(() => embedFonts([{ id: "comic-sans", alias: "x", weight: 400, style: "normal" }])).toThrow(
      FontMissingError,
    );
  });

  it("rejects templates whose regions leave the safe area or overlap", () => {
    const broken = structuredClone(FIXTURE_SQUARE_V1) as unknown as Record<string, unknown>;
    (broken.regions as Record<string, unknown>).quote = { x: 10, y: 10, width: 100, height: 100 };
    expect(templateSpecSchema.safeParse(broken).success).toBe(false);
  });
});

describe("determinism", () => {
  it("renders identical pixels for identical inputs", async () => {
    for (const name of ["short-dark", "busy-contrast", "accents"]) {
      const again = await renderPoster(browser, FIXTURES[name]!());
      expect(again.manifest.output.sha256, name).toBe(get(name).manifest.output.sha256);
      expect(again.png.equals(get(name).png), name).toBe(true);
    }
  }, 60_000);

  it("matches the golden hashes in the pinned image", () => {
    const hashes = Object.fromEntries([...results].map(([name, r]) => [name, r.manifest.output.sha256]));
    if (process.env.RENDER_GOLDEN_UPDATE === "1") {
      writeFileSync(GOLDEN_FILE, `${JSON.stringify(hashes, null, 2)}\n`);
      return;
    }
    if (process.env.RENDER_GOLDEN !== "1" || !existsSync(GOLDEN_FILE)) return;
    expect(hashes).toEqual(JSON.parse(readFileSync(GOLDEN_FILE, "utf8")));
  });
});
