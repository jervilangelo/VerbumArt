import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

/**
 * Workers run under plain Node with type stripping, unlike the app and Vitest. Loading each entry
 * point catches syntax Node cannot strip (parameter properties, enums) and unresolved path aliases.
 */
function run(script: string, env: Record<string, string>) {
  return spawnSync(process.execPath, [script], {
    env: { PATH: process.env.PATH ?? "", ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
    timeout: 30_000,
  });
}

describe("worker entry points", () => {
  it("the poster worker loads and refuses non-local environments", () => {
    const result = run("workers/drain-posters.ts", { VERBUMART_ENV: "production" });
    expect(result.stderr).toContain("Refusing to run with VERBUMART_ENV=production");
    expect(result.status).toBe(2);
  });

  it("the poster worker refuses a non-local database", () => {
    const result = run("workers/drain-posters.ts", {
      VERBUMART_ENV: "local",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SECRET_KEY: "not-a-real-key",
    });
    expect(result.status).toBe(2);
  });

  it("the offline render CLI loads", () => {
    const result = run("workers/render-poster.ts", {});
    expect(result.stdout + result.stderr).toContain("Usage: node workers/render-poster.ts");
  });
});
