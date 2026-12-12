import { z } from "zod";

/**
 * Render manifest, schema version 1 (MASTER_PLAN §3 poster-designer): everything needed to audit
 * or reproduce a poster: inputs, versions, geometry, typography, contrast and output hash. Stored
 * immutably with the poster (generated_posters.manifest) and checked by quality gates (Phase 6).
 */

const rect = z.strictObject({ x: z.number(), y: z.number(), width: z.number(), height: z.number() });

export const renderManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  renderer: z.strictObject({ version: z.string(), playwright: z.string(), browser: z.string() }),
  template: z.strictObject({ id: z.string(), revision: z.int() }),
  size: z.strictObject({ width: z.int(), height: z.int() }),
  inputs: z.strictObject({
    displayText: z.string(),
    attribution: z.string(),
    watermark: z.string().nullable(),
    imageSha256: z.string().regex(/^[0-9a-f]{64}$/),
    imageSize: z.strictObject({ width: z.int(), height: z.int() }),
    crop: z.strictObject({ x: z.int(), y: z.int(), size: z.int() }),
    palette: z.strictObject({ ink: z.string(), paper: z.string() }),
  }),
  fonts: z.array(z.strictObject({ id: z.string(), file: z.string(), sha256: z.string() })),
  layout: z.strictObject({
    variant: z.enum(["overlay", "panel"]),
    textColor: z.string(),
    overlayColor: z.string(),
    overlayOpacity: z.number(),
    measuredContrast: z.number(),
    quoteFontPx: z.int(),
    attributionFontPx: z.int(),
    quoteOverflow: z.boolean(),
    attributionOverflow: z.boolean(),
    upscale: z.number(),
  }),
  /** Layout adjustments requested by bounded regeneration (Phase 6). */
  adjustments: z.strictObject({ forcePanel: z.boolean(), expandQuote: z.boolean() }),
  /** Effective text regions after adjustments; quality gates check boxes against these. */
  regions: z.strictObject({ quote: rect, attribution: rect }),
  boxes: z.strictObject({ quote: rect, attribution: rect, watermark: rect.nullable() }),
  text: z.strictObject({ quote: z.string(), attribution: z.string() }),
  missingGlyphs: z.array(z.string()),
  networkRequests: z.int(),
  /** ok, or review when a soft or hard condition needs a person (Phase 6 decides gates). */
  status: z.enum(["ok", "review"]),
  warnings: z.array(z.string()),
  output: z.strictObject({
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    bytes: z.int(),
    width: z.int(),
    height: z.int(),
  }),
});

export type RenderManifest = z.infer<typeof renderManifestSchema>;
