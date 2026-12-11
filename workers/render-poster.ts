#!/usr/bin/env node
/**
 * Worker CLI: renders one poster from a job file and writes the PNG and its manifest.
 *
 *   node workers/render-poster.ts <job.json> <out-dir>
 *
 * job.json: { "template": "fixture-square", "displayText", "attribution", "watermark"?,
 *             "palette": {"ink","paper"}, "image": "path/to/art.png|jpg|webp", "crop"? }
 *
 * Runs offline: the artwork must already be on disk. Storage upload and database registration go
 * through the worker broker (MASTER_PLAN §6, Phase 9).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";

import { z } from "zod";

import { BUILT_IN_TEMPLATES } from "../lib/rendering/template.ts";

import { launchRenderer, renderPoster } from "./render/renderer.ts";

const jobSchema = z.strictObject({
  template: z.string(),
  displayText: z.string().min(1).max(2000),
  attribution: z.string().min(1).max(300),
  watermark: z
    .strictObject({
      text: z.string().min(1).max(80),
      position: z.enum(["bottom-right", "bottom-left", "top-right", "top-left"]),
    })
    .nullable()
    .default(null),
  palette: z.strictObject({
    ink: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    paper: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  }),
  image: z.string().min(1),
  crop: z.strictObject({ x: z.int().min(0), y: z.int().min(0), size: z.int().positive() }).optional(),
});

const MIME: Record<string, "image/png" | "image/jpeg" | "image/webp"> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const [jobPath, outDir] = process.argv.slice(2);
if (!jobPath || !outDir) {
  console.error("Usage: node workers/render-poster.ts <job.json> <out-dir>");
  process.exit(2);
}

const job = jobSchema.parse(JSON.parse(readFileSync(jobPath, "utf8")));
const template = BUILT_IN_TEMPLATES[job.template];
if (!template) {
  console.error(`Unknown template: ${job.template}`);
  process.exit(2);
}
const imagePath = resolve(jobPath, "..", job.image);
const mime = MIME[extname(imagePath).toLowerCase()];
if (!mime) {
  console.error("Artwork must be PNG, JPEG or WebP.");
  process.exit(2);
}

const browser = await launchRenderer();
try {
  const { png, manifest } = await renderPoster(browser, {
    template,
    displayText: job.displayText,
    attribution: job.attribution,
    watermark: job.watermark,
    palette: job.palette,
    image: { bytes: readFileSync(imagePath), mime },
    ...(job.crop ? { crop: job.crop } : {}),
  });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `${manifest.output.sha256}.png`), png);
  writeFileSync(
    join(outDir, `${manifest.output.sha256}.manifest.json`),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  console.warn(`${manifest.status}: ${manifest.output.sha256} ${manifest.warnings.join(", ")}`);
  process.exitCode = manifest.status === "ok" ? 0 : 3;
} finally {
  await browser.close();
}
