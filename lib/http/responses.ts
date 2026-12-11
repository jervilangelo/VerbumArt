/**
 * Shared JSON response helpers for route handlers (MASTER_PLAN §8 HTTP conventions).
 * Every API response is private and uncached and carries a request ID for support and logs.
 */

export const REQUEST_ID_HEADER = "X-Request-Id";

export function newRequestId(): string {
  return crypto.randomUUID();
}

function headersFor(requestId: string, extra?: Record<string, string>): Headers {
  const headers = new Headers({ "Cache-Control": "no-store, max-age=0", [REQUEST_ID_HEADER]: requestId });
  for (const [name, value] of Object.entries(extra ?? {})) headers.set(name, value);
  return headers;
}

export function jsonResponse(body: unknown, init: { status?: number; requestId: string }): Response {
  return Response.json(body, { status: init.status ?? 200, headers: headersFor(init.requestId) });
}

/** `{data: T}` for single results (§8). */
export function dataResponse(data: unknown, init: { status?: number; requestId: string }): Response {
  return jsonResponse({ data }, init);
}

export function noContent(requestId: string): Response {
  return new Response(null, { status: 204, headers: headersFor(requestId) });
}

export interface ErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

/** The §8 error envelope: `{error:{code,message,requestId,fields?}}`. */
export function errorResponse(
  status: number,
  error: ErrorBody,
  requestId: string,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(
    { error: { ...error, requestId } },
    { status, headers: headersFor(requestId, extraHeaders) },
  );
}
