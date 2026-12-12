import { createHash } from "node:crypto";
import { createRequire } from "node:module";

import { chromium, type Browser, type Page } from "playwright";

import { decideContrast, type Rgb } from "../../lib/rendering/contrast.ts";
import {
  ATTRIBUTION_ALIAS,
  QUOTE_ALIAS,
  buildPosterDocument,
  type PosterContent,
} from "../../lib/rendering/document.ts";
import { embedFonts } from "../../lib/rendering/fonts.ts";
import { renderManifestSchema, type RenderManifest } from "../../lib/rendering/manifest.ts";
import type { TemplateSpec } from "../../lib/rendering/template.ts";

/**
 * Deterministic poster renderer (MASTER_PLAN §2 workers, §4 render gates). Runs in the worker,
 * never in a Vercel request: pinned Playwright Chromium, fixed viewport and device scale, no
 * network, fonts ready before measuring, integer binary-search typography, and a manifest that
 * records every input, decision and the output hash.
 */
export const RENDERER_VERSION = "renderer@1";
export const MAX_UPSCALE = 1.25;

const require = createRequire(import.meta.url);
const PLAYWRIGHT_VERSION = (require("playwright/package.json") as { version: string }).version;

// Flags chosen for reproducible text rasterization across runs in the pinned image.
const CHROMIUM_ARGS = [
  "--font-render-hinting=none",
  "--disable-lcd-text",
  "--force-color-profile=srgb",
  "--disable-gpu",
  "--hide-scrollbars",
  "--disable-partial-raster",
  "--disable-skia-runtime-opts",
];

export interface RenderJob {
  template: TemplateSpec;
  displayText: string;
  attribution: string;
  watermark: PosterContent["watermark"];
  palette: { ink: string; paper: string };
  image: { bytes: Uint8Array; mime: "image/png" | "image/jpeg" | "image/webp" };
  /** Square crop in source pixels; centred when omitted. */
  crop?: { x: number; y: number; size: number };
  /** Where to anchor the square crop when no explicit crop is given (§4 crop focal point). */
  focus?: "center" | "top" | "bottom" | "left" | "right";
  /** Bounded-regeneration adjustments (Phase 6): force the text panel, enlarge the quotation region. */
  adjustments?: { forcePanel?: boolean; expandQuote?: boolean };
}

/** Applies layout adjustments to a copy of the template; the quotation can grow up to the safe area. */
export function effectiveTemplate(
  template: TemplateSpec,
  adjustments: RenderJob["adjustments"],
): TemplateSpec {
  if (!adjustments?.expandQuote) return template;
  const top = template.safeArea + 18;
  const bottom = template.regions.attribution.y - 16;
  return {
    ...template,
    regions: { ...template.regions, quote: { ...template.regions.quote, y: top, height: bottom - top } },
  };
}

export interface RenderResult {
  png: Buffer;
  manifest: RenderManifest;
}

// Plain fields, not parameter properties: Node runs workers with type stripping only.
export class RenderError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "RenderError";
  }
}

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export async function launchRenderer(): Promise<Browser> {
  return chromium.launch({ args: CHROMIUM_ARGS });
}

async function imageSize(page: Page, dataUrl: string): Promise<{ width: number; height: number }> {
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  }, dataUrl);
}

/** Largest square crop anchored at the requested focus. */
export function focusCrop(size: { width: number; height: number }, focus: NonNullable<RenderJob["focus"]>) {
  const side = Math.min(size.width, size.height);
  const spareX = size.width - side;
  const spareY = size.height - side;
  const x = focus === "left" ? 0 : focus === "right" ? spareX : Math.floor(spareX / 2);
  const y = focus === "top" ? 0 : focus === "bottom" ? spareY : Math.floor(spareY / 2);
  return { x, y, size: side };
}

/** Estimated watermark area, so its contrast is guaranteed along with the text (sampled conservatively). */
function watermarkRegion(template: TemplateSpec, job: RenderJob) {
  if (!job.watermark) return [];
  const { width, height } = template.size;
  const m = template.watermark.marginPx;
  const w = Math.min(420, Math.round(job.watermark.text.length * template.watermark.sizePx * 0.62) + 8);
  const h = Math.round(template.watermark.sizePx * 1.6);
  return [
    {
      x: job.watermark.position.endsWith("left") ? m : width - m - w,
      y: job.watermark.position.startsWith("top") ? m : height - m - h,
      width: w,
      height: h,
    },
  ];
}

export async function renderPoster(browser: Browser, job: RenderJob): Promise<RenderResult> {
  const template = effectiveTemplate(job.template, job.adjustments);
  const adjustments = {
    forcePanel: job.adjustments?.forcePanel === true,
    expandQuote: job.adjustments?.expandQuote === true,
  };
  const { width, height } = template.size;
  const fonts = embedFonts([
    {
      id: template.typography.quote.font,
      alias: QUOTE_ALIAS,
      weight: template.typography.quote.weight,
      style: template.typography.quote.style,
    },
    {
      id: template.typography.attribution.font,
      alias: ATTRIBUTION_ALIAS,
      weight: template.typography.attribution.weight,
      style: template.typography.attribution.style,
    },
    { id: template.typography.attribution.font, alias: ATTRIBUTION_ALIAS, weight: 400, style: "normal" },
  ]);

  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: "light",
    reducedMotion: "reduce",
    javaScriptEnabled: true,
    offline: true,
  });
  let networkRequests = 0;
  const page = await context.newPage();
  page.on("request", (request) => {
    if (!request.url().startsWith("data:") && request.url() !== "about:blank") networkRequests += 1;
  });
  await page.route("**/*", (route) => route.abort());

  try {
    const dataUrl = `data:${job.image.mime};base64,${Buffer.from(job.image.bytes).toString("base64")}`;
    const natural = await imageSize(page, dataUrl);
    const crop = job.crop ?? focusCrop(natural, job.focus ?? "center");
    if (
      crop.x < 0 ||
      crop.y < 0 ||
      crop.size <= 0 ||
      crop.x + crop.size > natural.width ||
      crop.y + crop.size > natural.height
    ) {
      throw new RenderError("invalid_crop", "The crop falls outside the image.");
    }

    const html = buildPosterDocument(
      template,
      {
        displayText: job.displayText,
        attribution: job.attribution,
        watermark: job.watermark,
        palette: job.palette,
        image: { dataUrl, width: natural.width, height: natural.height },
        crop,
      },
      fonts.css,
    );
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await (document.getElementById("art") as HTMLImageElement).decode();
    });

    // Sample the quotation and attribution regions as displayed (64 px wide grids).
    const pixels = await page.evaluate(
      ({ regions, crop: c, scale }) => {
        const img = document.getElementById("art") as HTMLImageElement;
        const out: number[] = [];
        for (const r of regions) {
          const w = 64;
          const h = Math.max(1, Math.round((64 * r.height) / r.width));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(
            img,
            c.x + r.x / scale,
            c.y + r.y / scale,
            r.width / scale,
            r.height / scale,
            0,
            0,
            w,
            h,
          );
          const data = ctx.getImageData(0, 0, w, h).data;
          for (let i = 0; i < data.length; i += 4) out.push(data[i]!, data[i + 1]!, data[i + 2]!);
        }
        return out;
      },
      {
        regions: [template.regions.quote, template.regions.attribution, ...watermarkRegion(template, job)],
        crop,
        scale: width / crop.size,
      },
    );
    const rgb: Rgb[] = [];
    for (let i = 0; i < pixels.length; i += 3) rgb.push([pixels[i]!, pixels[i + 1]!, pixels[i + 2]!]);
    const contrast = decideContrast(rgb, job.palette, {
      // Forcing the panel skips the overlay search entirely.
      maxOpacity: adjustments.forcePanel ? -1 : template.overlay.maxOpacity,
      step: template.overlay.step,
      minContrast: template.minContrast,
    });

    await page.evaluate((d) => {
      const poster = document.getElementById("poster")!;
      poster.style.setProperty("--text", d.textColor);
      poster.style.setProperty("--overlay", d.overlayColor);
      poster.style.setProperty("--overlay-opacity", String(d.overlayOpacity));
      poster.style.setProperty("--panel-opacity", d.variant === "panel" ? "1" : "0");
    }, contrast);

    // Largest integer size that fits the box; never truncates (§4: overlong text goes to review).
    const fit = (args: { id: string; prop: string; start: number; floor: number }) =>
      page.evaluate(({ id, prop, start, floor }) => {
        const span = document.getElementById(id)!;
        const box = span.parentElement!;
        const poster = document.getElementById("poster")!;
        const fits = (px: number) => {
          poster.style.setProperty(prop, `${px}px`);
          return (
            span.scrollWidth <= box.clientWidth && span.getBoundingClientRect().height <= box.clientHeight
          );
        };
        if (fits(start)) return { size: start, overflow: false };
        if (!fits(floor)) return { size: floor, overflow: true };
        let lo = floor;
        let hi = start;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (fits(mid)) lo = mid;
          else hi = mid;
        }
        fits(lo);
        return { size: lo, overflow: false };
      }, args);

    const quoteFit = await fit({
      id: "quote-text",
      prop: "--quote-size",
      start: template.typography.quote.startPx,
      floor: template.typography.quote.floorPx,
    });
    const attributionFit = await fit({
      id: "attribution-text",
      prop: "--attribution-size",
      start: template.typography.attribution.startPx,
      floor: template.typography.attribution.floorPx,
    });

    const measured = await page.evaluate(
      ({ items }) => {
        const ctx = document.createElement("canvas").getContext("2d")!;
        const missing = new Set<string>();
        for (const item of items) {
          for (const ch of new Set([...item.text])) {
            if (/\s/u.test(ch)) continue;
            let absent = true;
            for (const fallback of ["monospace", "serif", "sans-serif"]) {
              ctx.font = `${item.style} ${item.weight} 40px '${item.alias}', ${fallback}`;
              const withFont = ctx.measureText(ch).width;
              ctx.font = `${item.style} ${item.weight} 40px ${fallback}`;
              if (withFont !== ctx.measureText(ch).width) {
                absent = false;
                break;
              }
            }
            if (absent) missing.add(ch);
          }
        }
        const rect = (id: string) => {
          const el = document.getElementById(id);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return {
            x: Math.round(r.x),
            y: Math.round(r.y),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        };
        return {
          missing: [...missing].sort(),
          quote: rect("quote-text")!,
          attribution: rect("attribution-text")!,
          watermark: rect("watermark"),
          quoteText: document.getElementById("quote-text")!.textContent ?? "",
          attributionText: document.getElementById("attribution-text")!.textContent ?? "",
        };
      },
      {
        items: [
          {
            text: job.displayText,
            alias: QUOTE_ALIAS,
            style: template.typography.quote.style,
            weight: template.typography.quote.weight,
          },
          {
            text: job.attribution,
            alias: ATTRIBUTION_ALIAS,
            style: template.typography.attribution.style,
            weight: template.typography.attribution.weight,
          },
        ],
      },
    );

    const png = await page.screenshot({
      type: "png",
      clip: { x: 0, y: 0, width, height },
      animations: "disabled",
      caret: "hide",
      scale: "css",
    });

    const upscale = Math.round((width / crop.size) * 1000) / 1000;
    const warnings: string[] = [];
    if (quoteFit.overflow) warnings.push("quote_overflow");
    if (attributionFit.overflow) warnings.push("attribution_overflow");
    if (measured.missing.length > 0) warnings.push("missing_glyphs");
    if (upscale > MAX_UPSCALE) warnings.push("upscale_beyond_limit");
    if (contrast.variant === "panel") warnings.push("text_panel_variant");
    if (measured.quoteText !== job.displayText.normalize("NFC") && measured.quoteText !== job.displayText) {
      warnings.push("quote_text_mismatch");
    }
    if (networkRequests > 0) warnings.push("network_requests");
    const blocking = warnings.filter((w) => w !== "text_panel_variant");

    const manifest = renderManifestSchema.parse({
      schemaVersion: 1,
      renderer: { version: RENDERER_VERSION, playwright: PLAYWRIGHT_VERSION, browser: browser.version() },
      template: { id: template.id, revision: template.revision },
      size: { width, height },
      inputs: {
        displayText: job.displayText,
        attribution: job.attribution,
        watermark: job.watermark?.text ?? null,
        imageSha256: sha256(job.image.bytes),
        imageSize: natural,
        crop,
        palette: job.palette,
      },
      fonts: fonts.files,
      layout: {
        variant: contrast.variant,
        textColor: contrast.textColor,
        overlayColor: contrast.overlayColor,
        overlayOpacity: contrast.overlayOpacity,
        measuredContrast: contrast.measuredContrast,
        quoteFontPx: quoteFit.size,
        attributionFontPx: attributionFit.size,
        quoteOverflow: quoteFit.overflow,
        attributionOverflow: attributionFit.overflow,
        upscale,
      },
      adjustments,
      regions: { quote: template.regions.quote, attribution: template.regions.attribution },
      boxes: { quote: measured.quote, attribution: measured.attribution, watermark: measured.watermark },
      text: { quote: measured.quoteText, attribution: measured.attributionText },
      missingGlyphs: measured.missing,
      networkRequests,
      status: blocking.length > 0 ? "review" : "ok",
      warnings,
      output: { sha256: sha256(png), bytes: png.byteLength, width, height },
    });
    return { png, manifest };
  } finally {
    await context.close();
  }
}
