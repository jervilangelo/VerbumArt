import { jsonResponse, newRequestId } from "@/lib/http/responses";

export const dynamic = "force-dynamic";

/** Liveness: the process is up and serving. Never touches dependencies. */
export function GET(): Response {
  return jsonResponse({ status: "ok" }, { requestId: newRequestId() });
}
