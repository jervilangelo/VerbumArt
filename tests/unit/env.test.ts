import { describe, expect, it } from "vitest";

import { EnvValidationError, parseServerEnv } from "@/lib/env/schema";

const PUBLISHABLE = "sb_publishable_0123456789abcdefghij";
const fakeJwt = (payload: object) =>
  ["e30", Buffer.from(JSON.stringify(payload)).toString("base64url"), "signature"].join(".");

function issuesFor(raw: Record<string, string | undefined>) {
  try {
    parseServerEnv(raw);
  } catch (error) {
    if (error instanceof EnvValidationError) return error.issues;
    throw error;
  }
  throw new Error("expected EnvValidationError");
}

describe("parseServerEnv", () => {
  it("defaults to a local environment with Supabase unconfigured", () => {
    expect(parseServerEnv({})).toEqual({ environment: "local", siteUrl: null, supabase: null });
  });

  it("treats empty strings as unset, as .env files commonly produce them", () => {
    expect(
      parseServerEnv({
        VERBUMART_ENV: "",
        NEXT_PUBLIC_SUPABASE_URL: "",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: " ",
      }),
    ).toEqual({ environment: "local", siteUrl: null, supabase: null });
  });

  it("returns normalized Supabase and site configuration", () => {
    const env = parseServerEnv({
      VERBUMART_ENV: "production",
      VERCEL_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "https://verbumart.example/",
      NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co/",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
    });
    expect(env).toEqual({
      environment: "production",
      siteUrl: "https://verbumart.example",
      supabase: { url: "https://abc.supabase.co", publishableKey: PUBLISHABLE },
    });
  });

  it("accepts a legacy anon JWT as the publishable key", () => {
    const env = parseServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: fakeJwt({ role: "anon" }),
    });
    expect(env.supabase?.url).toBe("http://127.0.0.1:54321");
  });

  it("rejects an unknown environment name", () => {
    expect(issuesFor({ VERBUMART_ENV: "staging" })).toEqual([
      expect.objectContaining({ variable: "VERBUMART_ENV" }),
    ]);
  });

  it("rejects malformed and non-http URLs", () => {
    expect(issuesFor({ NEXT_PUBLIC_SITE_URL: "not a url" })[0]?.variable).toBe("NEXT_PUBLIC_SITE_URL");
    expect(
      issuesFor({
        NEXT_PUBLIC_SUPABASE_URL: "ftp://abc",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
      })[0]?.variable,
    ).toBe("NEXT_PUBLIC_SUPABASE_URL");
  });

  it("requires the Supabase URL and key together", () => {
    expect(issuesFor({ NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co" })).toEqual([
      expect.objectContaining({ variable: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" }),
    ]);
  });

  it.each(["preview", "production"])("requires https Supabase configuration in %s", (environment) => {
    expect(issuesFor({ VERBUMART_ENV: environment }).map((i) => i.variable)).toContain(
      "NEXT_PUBLIC_SUPABASE_URL",
    );
    expect(
      issuesFor({
        VERBUMART_ENV: environment,
        NEXT_PUBLIC_SUPABASE_URL: "http://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
      })[0]?.message,
    ).toMatch(/https/);
  });

  it.each([
    ["production", "preview"],
    ["preview", "production"],
    ["development", "production"],
  ])("rejects crossed mappings: Vercel %s with VERBUMART_ENV=%s", (vercelEnv, verbumartEnv) => {
    const issues = issuesFor({
      VERCEL_ENV: vercelEnv,
      VERBUMART_ENV: verbumartEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
    });
    expect(issues).toEqual([expect.objectContaining({ variable: "VERBUMART_ENV" })]);
  });

  it("rejects a secret key placed in the publishable key variable", () => {
    for (const key of ["sb_secret_0123456789abcdefghij", fakeJwt({ role: "service_role" })]) {
      const issues = issuesFor({
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
      });
      expect(issues).toEqual([expect.objectContaining({ variable: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" })]);
    }
  });

  it("rejects secret-looking variables exposed with the NEXT_PUBLIC_ prefix", () => {
    const issues = issuesFor({
      NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "x",
      NEXT_PUBLIC_META_APP_SECRET: "y",
    });
    expect(issues.map((i) => i.variable).sort()).toEqual([
      "NEXT_PUBLIC_META_APP_SECRET",
      "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
    ]);
  });

  it("never includes variable values in the error message", () => {
    const secret = "sb_secret_DO_NOT_PRINT_0123456789";
    try {
      parseServerEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: secret,
      });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain(secret);
    }
  });
});
