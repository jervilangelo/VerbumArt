import { describe, expect, it, vi } from "vitest";

import { checkReadiness, probeDatabase } from "@/lib/health/readiness";

const supabase = { url: "https://abc.supabase.co", publishableKey: "sb_publishable_0123456789abcdefghij" };

const respond = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe("probeDatabase", () => {
  it("calls the readiness RPC with the publishable key and a timeout", async () => {
    const fetchMock = respond(true);
    await expect(probeDatabase(supabase, { fetch: fetchMock })).resolves.toBe("ok");

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://abc.supabase.co/rest/v1/rpc/readiness_probe");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("apikey")).toBe(supabase.publishableKey);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.redirect).toBe("error");
  });

  it("reports not_configured without making a request", async () => {
    const fetchMock = respond(true);
    await expect(probeDatabase(null, { fetch: fetchMock })).resolves.toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [500, true],
    [401, { message: "Invalid API key" }],
    [404, { code: "PGRST202" }],
  ])("reports error for HTTP %i", async (status, body) => {
    await expect(probeDatabase(supabase, { fetch: respond(body, status) })).resolves.toBe("error");
  });

  it("reports error when the probe answers with something other than true", async () => {
    await expect(probeDatabase(supabase, { fetch: respond(false) })).resolves.toBe("error");
  });

  it("reports unreachable when the network call fails", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    await expect(probeDatabase(supabase, { fetch: fetchMock })).resolves.toBe("unreachable");
  });

  it("reports timeout when the database does not answer within the deadline", async () => {
    const hang: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const started = Date.now();
    await expect(probeDatabase(supabase, { fetch: hang, timeoutMs: 50 })).resolves.toBe("timeout");
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe("checkReadiness", () => {
  it("is ready only when the database probe succeeds", async () => {
    await expect(checkReadiness(supabase, { fetch: respond(true) })).resolves.toEqual({
      ready: true,
      checks: { database: "ok" },
    });
    await expect(checkReadiness(supabase, { fetch: respond(null, 503) })).resolves.toEqual({
      ready: false,
      checks: { database: "error" },
    });
  });
});
