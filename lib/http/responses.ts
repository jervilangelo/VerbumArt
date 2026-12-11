/**
 * Shared JSON response helpers for route handlers (MASTER_PLAN §8 HTTP conventions).
 * Every API response is private and uncached and carries a request ID for support and logs.
 */

export const REQUEST_ID_HEADER = "X-Request-Id";

export function newRequestId(): string {
  return crypto.randomUUID();
}

export function jsonResponse(body: unknown, init: { status?: number; requestId: string }): Response {
  return Response.json(body, {
    status: init.status ?? 200,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      [REQUEST_ID_HEADER]: init.requestId,
    },
  });
}
