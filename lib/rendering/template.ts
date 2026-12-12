import { z } from "zod";

// Relative with extension: workers load this module with Node type stripping (no path aliases).
import { FONT_IDS } from "../branding/options.ts";

/**
 * Poster templates (MASTER_PLAN §4 "Render and quality gates"): restricted data, never code or
 * markup. A template positions regions on a fixed canvas, names font asset IDs, sets typography
 * bounds and overlay limits. Text is always escaped into static HTML by the renderer.
 */

const box = z.strictObject({
  x: z.int().min(0),
  y: z.int().min(0),
  width: z.int().positive(),
  height: z.int().positive(),
});

export const templateSpecSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    id: z.string().regex(/^[a-z0-9-]{1,64}$/),
    revision: z.int().positive(),
    size: z.strictObject({ width: z.int().min(320).max(4096), height: z.int().min(320).max(4096) }),
    safeArea: z.int().min(0).max(400),
    regions: z.strictObject({ quote: box, attribution: box }),
    typography: z.strictObject({
      quote: z.strictObject({
        font: z.enum(FONT_IDS),
        style: z.enum(["normal", "italic"]),
        weight: z.union([z.literal(400), z.literal(600)]),
        startPx: z.int().min(12).max(200),
        floorPx: z.int().min(12).max(200),
        lineHeight: z.number().min(1).max(2),
        align: z.enum(["left", "center"]),
      }),
      attribution: z.strictObject({
        font: z.enum(FONT_IDS),
        style: z.enum(["normal", "italic"]),
        weight: z.union([z.literal(400), z.literal(600)]),
        startPx: z.int().min(12).max(120),
        floorPx: z.int().min(12).max(120),
        lineHeight: z.number().min(1).max(2),
        align: z.enum(["left", "center"]),
      }),
    }),
    overlay: z.strictObject({
      /** Highest overlay opacity before switching to the text-panel variant. */
      maxOpacity: z.number().min(0).max(0.9),
      step: z.number().min(0.01).max(0.25),
    }),
    /** Minimum contrast for text over its background, measured conservatively (§4: 4.5:1). */
    minContrast: z.number().min(3).max(21),
    watermark: z.strictObject({ sizePx: z.int().min(10).max(60), marginPx: z.int().min(0).max(200) }),
  })
  .superRefine((t, ctx) => {
    for (const [name, region] of Object.entries(t.regions)) {
      if (
        region.x < t.safeArea ||
        region.y < t.safeArea ||
        region.x + region.width > t.size.width - t.safeArea ||
        region.y + region.height > t.size.height - t.safeArea
      ) {
        ctx.addIssue({ code: "custom", path: ["regions", name], message: "Region leaves the safe area." });
      }
    }
    for (const role of ["quote", "attribution"] as const) {
      if (t.typography[role].floorPx > t.typography[role].startPx) {
        ctx.addIssue({ code: "custom", path: ["typography", role], message: "Floor exceeds start size." });
      }
    }
    const q = t.regions.quote;
    const a = t.regions.attribution;
    const overlaps =
      q.x < a.x + a.width && a.x < q.x + q.width && q.y < a.y + a.height && a.y < q.y + q.height;
    if (overlaps) ctx.addIssue({ code: "custom", path: ["regions"], message: "Text regions overlap." });
  });

export type TemplateSpec = z.infer<typeof templateSpecSchema>;

/**
 * Independently styled fixture template (§11 Phase 5: accepted while pilot references are
 * pending). Implements the pilot rules: 1080 × 1080, ≥54 px safe area, quotation from 64 px down to
 * a 36 px floor, attribution floor 24 px.
 */
export const FIXTURE_SQUARE_V1: TemplateSpec = templateSpecSchema.parse({
  schemaVersion: 1,
  id: "fixture-square",
  revision: 1,
  size: { width: 1080, height: 1080 },
  safeArea: 54,
  regions: {
    quote: { x: 108, y: 162, width: 864, height: 610 },
    attribution: { x: 108, y: 812, width: 864, height: 110 },
  },
  typography: {
    quote: {
      font: "source-serif-4",
      style: "italic",
      weight: 400,
      startPx: 64,
      floorPx: 36,
      lineHeight: 1.25,
      align: "center",
    },
    attribution: {
      font: "source-sans-3",
      style: "normal",
      weight: 600,
      startPx: 30,
      floorPx: 24,
      lineHeight: 1.3,
      align: "center",
    },
  },
  overlay: { maxOpacity: 0.72, step: 0.04 },
  minContrast: 4.5,
  watermark: { sizePx: 22, marginPx: 60 },
});

export const BUILT_IN_TEMPLATES: Record<string, TemplateSpec> = {
  [FIXTURE_SQUARE_V1.id]: FIXTURE_SQUARE_V1,
};
