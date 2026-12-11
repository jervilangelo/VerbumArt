/**
 * Runs once when a Next.js server instance starts. Fails fast on invalid configuration so that a
 * misconfigured deployment never serves traffic (MASTER_PLAN §11, Phase 1).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { getServerEnv } = await import("@/lib/env/server");
  const env = getServerEnv();

  if (env.supabase === null) {
    console.warn(
      `[verbumart] Supabase is not configured for the ${env.environment} environment. ` +
        "GET /api/v1/health/ready will report not_configured until it is.",
    );
  }
}
