import { expect, test } from "@playwright/test";

const databaseAvailable = process.env.E2E_DATABASE === "available";

// API checks do not depend on the viewport, so run them once.
test.skip(({ isMobile }) => isMobile, "API checks run in the desktop project only");

test("GET /api/v1/health/live reports the process is up", async ({ request }) => {
  const response = await request.get("/api/v1/health/live");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["x-request-id"]).toBeTruthy();
});

test("responses carry the baseline security headers", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-powered-by"]).toBeUndefined();
});

if (databaseAvailable) {
  test("GET /api/v1/health/ready reports ready against the local database", async ({ request }) => {
    const response = await request.get("/api/v1/health/ready");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", checks: { database: "ok" } });
  });
} else {
  test("GET /api/v1/health/ready returns 503 when the database is unreachable", async ({ request }) => {
    const response = await request.get("/api/v1/health/ready");
    expect(response.status()).toBe(503);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ status: "unavailable", checks: { database: "unreachable" } });
    expect(text).not.toContain("127.0.0.1");
    expect(text).not.toContain("sb_publishable");
    expect(response.headers()["cache-control"]).toContain("no-store");
  });
}
