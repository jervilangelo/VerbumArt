import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${PORT}`;

/**
 * Fixture-only browser smoke (MASTER_PLAN §11, Phase 1). Runs against a production build.
 *
 * By default the server points at a closed local port, so the readiness probe must fail with 503.
 * CI's database job sets E2E_DATABASE=available and real local Supabase values instead.
 */
const databaseAvailable = process.env.E2E_DATABASE === "available";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } } },
  ],
  webServer: {
    command: `pnpm start --port ${PORT} --hostname 127.0.0.1`,
    url: `${baseURL}/api/v1/health/live`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: databaseAvailable
      ? {}
      : {
          VERBUMART_ENV: "test",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:9",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e_fixture_not_a_real_key",
        },
  },
});
