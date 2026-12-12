import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/**
 * Licensed font assets for rendering (MASTER_PLAN §4: local checked assets, no remote requests).
 * Fonts come from pinned @fontsource packages (SIL OFL 1.1, licence file in each package) and are
 * embedded as data URLs with their unicode-range, latin and latin-ext subsets only.
 */

export const FONT_PACKAGES: Record<string, { package: string; family: string }> = {
  "source-serif-4": { package: "@fontsource/source-serif-4", family: "Source Serif 4" },
  "source-sans-3": { package: "@fontsource/source-sans-3", family: "Source Sans 3" },
  "eb-garamond": { package: "@fontsource/eb-garamond", family: "EB Garamond" },
  "libre-baskerville": { package: "@fontsource/libre-baskerville", family: "Libre Baskerville" },
  lora: { package: "@fontsource/lora", family: "Lora" },
  "cormorant-garamond": { package: "@fontsource/cormorant-garamond", family: "Cormorant Garamond" },
};

export const FONT_SUBSETS = ["latin", "latin-ext"] as const;

export class FontMissingError extends Error {
  readonly fontId: string;
  constructor(fontId: string) {
    super(`Font not available: ${fontId}`);
    this.fontId = fontId;
    this.name = "FontMissingError";
  }
}

const require = createRequire(import.meta.url);

function packageDir(pkg: string): string {
  return dirname(require.resolve(`${pkg}/package.json`));
}

export interface FontFace {
  /** Font ID from the template, e.g. source-serif-4. */
  id: string;
  /** CSS family alias used by the poster document. */
  alias: string;
  weight: 400 | 600;
  style: "normal" | "italic";
}

export interface EmbeddedFonts {
  css: string;
  files: { id: string; file: string; sha256: string }[];
}

/** Builds @font-face rules with embedded data for every requested face. */
export function embedFonts(faces: FontFace[]): EmbeddedFonts {
  const rules: string[] = [];
  const files: EmbeddedFonts["files"] = [];
  const unique = [...new Map(faces.map((f) => [`${f.alias}|${f.id}|${f.weight}|${f.style}`, f])).values()];
  for (const face of unique) {
    const entry = FONT_PACKAGES[face.id];
    if (!entry) throw new FontMissingError(face.id);
    let dir: string;
    try {
      dir = packageDir(entry.package);
    } catch {
      throw new FontMissingError(face.id);
    }
    const base = entry.package.split("/")[1]!;
    for (const subset of FONT_SUBSETS) {
      // The combined per-weight stylesheet labels one @font-face block per subset with its range.
      const cssFile = join(dir, `${face.weight}${face.style === "italic" ? "-italic" : ""}.css`);
      const fontFile = join(dir, "files", `${base}-${subset}-${face.weight}-${face.style}.woff2`);
      if (!existsSync(cssFile) || !existsSync(fontFile)) throw new FontMissingError(face.id);
      const block = new RegExp(
        `/\\* ${base}-${subset}-${face.weight}-${face.style} \\*/\\s*@font-face\\s*\\{([^}]*)\\}`,
      ).exec(readFileSync(cssFile, "utf8"))?.[1];
      const range = block ? /unicode-range:\s*([^;]+);/.exec(block)?.[1]?.trim() : undefined;
      if (!range) throw new FontMissingError(face.id);
      const bytes = readFileSync(fontFile);
      files.push({
        id: face.id,
        file: `${entry.package}/files/${base}-${subset}-${face.weight}-${face.style}.woff2`,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      });
      rules.push(
        `@font-face{font-family:'${face.alias}';font-style:${face.style};font-weight:${face.weight};font-display:block;` +
          `src:url(data:font/woff2;base64,${bytes.toString("base64")}) format('woff2');unicode-range:${range};}`,
      );
    }
  }
  return { css: rules.join("\n"), files };
}
