import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Route-level tests: the handlers read the environment at request time, so each test loads a fresh
 * module graph after stubbing variables and the network.
 */
async function loadReadyRoute() {
  vi.resetModules();
  return import("@/app/api/v1/health/ready/route");
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /api/v1/health/live", () => {
  it("returns 200 with a private, uncached body", async () => {
    const { GET } = await import("@/app/api/v1/health/live/route");
    const response = GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("GET /api/v1/health/ready", () => {
  it("returns 200 when the database probe succeeds", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_0123456789abcdefghij");
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json(true)));

    const { GET } = await loadReadyRoute();
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", checks: { database: "ok" } });
  });

  it("returns 503 when the database is unreachable, without leaking details", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_0123456789abcdefghij");
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("connect ECONNREFUSED")));

    const { GET } = await loadReadyRoute();
    const response = await GET();
    const text = await response.text();
    expect(response.status).toBe(503);
    expect(JSON.parse(text)).toEqual({ status: "unavailable", checks: { database: "unreachable" } });
    expect(text).not.toMatch(/supabase\.co|sb_publishable|ECONNREFUSED/);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("returns 503 when Supabase is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const { GET } = await loadReadyRoute();
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable", checks: { database: "not_configured" } });
  });

  it("returns 503 when the configuration is invalid", async () => {
    vi.stubEnv("VERBUMART_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { GET } = await loadReadyRoute();
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable", checks: { configuration: "invalid" } });
  });
});
