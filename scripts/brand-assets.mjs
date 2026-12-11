#!/usr/bin/env node
/**
 * Copies Phase 0 brand masters from assets/branding/ into the locations the app serves them from
 * (docs/branding/BRAND_GUIDELINES.md §12: "copy, don't fork").
 *
 *   node scripts/brand-assets.mjs sync    copy every mapped file
 *   node scripts/brand-assets.mjs check   exit 1 if any copy is missing or differs from its master
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = (path) => join(root, "assets/branding", path);
const target = (path) => join(root, path);

/** [master under assets/branding/, served copy relative to the repository root] */
export const BRAND_ASSET_MAP = [
  // App Router metadata files: Next.js generates the <link> and <meta> tags from these.
  ["icons/favicon.ico", "app/favicon.ico"],
  ["icons/favicon.svg", "app/icon.svg"],
  ["icons/apple-touch-icon.png", "app/apple-icon.png"],
  ["social/og-image.png", "app/opengraph-image.png"],
  // Logo lockups and web-manifest icons served from /brand/.
  ["logo/verbumart-horizontal-light.svg", "public/brand/verbumart-horizontal-light.svg"],
  ["logo/verbumart-horizontal-dark.svg", "public/brand/verbumart-horizontal-dark.svg"],
  ["logo/verbumart-symbol-light.svg", "public/brand/verbumart-symbol-light.svg"],
  ["logo/verbumart-symbol-dark.svg", "public/brand/verbumart-symbol-dark.svg"],
  ["icons/icon-192.png", "public/brand/icon-192.png"],
  ["icons/icon-512.png", "public/brand/icon-512.png"],
  ["icons/icon-maskable-512.png", "public/brand/icon-maskable-512.png"],
];

function main(mode) {
  if (mode === "sync") {
    for (const [from, to] of BRAND_ASSET_MAP) {
      mkdirSync(dirname(target(to)), { recursive: true });
      copyFileSync(source(from), target(to));
      console.warn(`copied ${relative(root, source(from))} -> ${to}`);
    }
  } else if (mode === "check") {
    const drift = BRAND_ASSET_MAP.filter(
      ([from, to]) => !existsSync(target(to)) || !readFileSync(source(from)).equals(readFileSync(target(to))),
    );
    if (drift.length > 0) {
      console.error("Brand assets differ from their masters in assets/branding/:");
      for (const [from, to] of drift) console.error(`  ${to} (master: assets/branding/${from})`);
      console.error("Run `pnpm brand:sync` and commit the result.");
      process.exit(1);
    }
    console.warn(`Brand assets match their masters (${BRAND_ASSET_MAP.length} files).`);
  } else {
    console.error("Usage: node scripts/brand-assets.mjs <sync|check>");
    process.exit(2);
  }
}

// Run only when invoked as a script, so tests can import BRAND_ASSET_MAP.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]);
}
