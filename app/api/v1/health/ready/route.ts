import { getServerEnv } from "@/lib/env/server";
import { EnvValidationError } from "@/lib/env/schema";
import { checkReadiness } from "@/lib/health/readiness";
import { jsonResponse, newRequestId } from "@/lib/http/responses";

export const dynamic = "force-dynamic";

/**
 * Readiness: probes the database with a 2 s timeout and returns 503 on any failure (MASTER_PLAN §8).
 * The body holds status codes only, never hostnames, keys or provider error text.
 */
export async function GET(): Promise<Response> {
  const requestId = newRequestId();

  let supabase;
  try {
    supabase = getServerEnv().supabase;
  } catch (error) {
    if (!(error instanceof EnvValidationError)) throw error;
    console.error(JSON.stringify({ event: "health.ready", requestId, configuration: "invalid" }));
    return jsonResponse(
      { status: "unavailable", checks: { configuration: "invalid" } },
      { status: 503, requestId },
    );
  }

  const report = await checkReadiness(supabase);
  if (!report.ready) {
    console.error(JSON.stringify({ event: "health.ready", requestId, ...report.checks }));
  }

  return jsonResponse(
    { status: report.ready ? "ok" : "unavailable", checks: report.checks },
    { status: report.ready ? 200 : 503, requestId },
  );
}
