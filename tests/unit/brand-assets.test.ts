import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { BRAND_ASSET_MAP } from "../../scripts/brand-assets.mjs";

describe("brand assets", () => {
  it.each(BRAND_ASSET_MAP)("serves %s unchanged at %s", (master, served) => {
    expect(readFileSync(served).equals(readFileSync(`assets/branding/${master}`))).toBe(true);
  });

  it("uses the token stylesheet from assets/branding as the single source", () => {
    expect(readFileSync("app/globals.css", "utf8")).toContain(
      '@import "../assets/branding/tokens/verbumart-tokens.css"',
    );
  });
});
