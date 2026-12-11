import "server-only";

import { z } from "zod";

import { ApiError } from "./errors";
import { errorResponse, newRequestId } from "./responses";

export const MAX_JSON_BYTES = 64 * 1024;

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Cookie-authenticated mutations must come from this origin (§2). Browsers always send Origin on
 * POST/PATCH/DELETE; requests without it, or from another site, are refused. The expected origin
 * comes from the request URL and from the Host (or proxy X-Forwarded-Host) header, which a
 * cross-site page cannot set for this site.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return request.headers.get("sec-fetch-site") === "same-origin";

  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const expected = new Set([url.origin]);
  if (host) expected.add(`${proto}://${host}`);
  return expected.has(origin);
}

function zodFields(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "body";
    fields[key] ??= issue.message;
  }
  return fields;
}

/** Parse a strict JSON body: application/json, at most 64 KiB, validated by the schema. */
export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    throw new ApiError(400, "invalid_parameters", "Send a JSON body with Content-Type: application/json.");
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_JSON_BYTES)
    throw new ApiError(400, "body_too_large", "The request body exceeds 64 KiB.");

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_JSON_BYTES) {
    throw new ApiError(400, "body_too_large", "The request body exceeds 64 KiB.");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid_json", "The request body is not valid JSON.");
  }
  return parseInput(schema, raw);
}

export function parseInput<T extends z.ZodType>(schema: T, raw: unknown): z.infer<T> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError(400, "invalid_parameters", "Some fields are invalid.", zodFields(result.error));
  }
  return result.data;
}

export const uuidParam = z.uuid({ error: "must be a UUID" });

export function parseIdParam(value: string, name = "id"): string {
  const result = uuidParam.safeParse(value);
  if (!result.success) throw new ApiError(404, "not_found", `No resource with that ${name}.`);
  return result.data;
}

type Handler<C> = (request: Request, context: C, meta: { requestId: string }) => Promise<Response>;

/** Wrap a route handler with request IDs, origin checks and the §8 error envelope. */
export function apiRoute<C>(handler: Handler<C>): (request: Request, context: C) => Promise<Response> {
  return async (request, context) => {
    const requestId = newRequestId();
    try {
      if (!SAFE_METHODS.has(request.method) && !isSameOriginRequest(request)) {
        throw new ApiError(403, "cross_origin", "Cross-origin requests are not allowed.");
      }
      return await handler(request, context, { requestId });
    } catch (error) {
      if (error instanceof ApiError) {
        const body = {
          code: error.code,
          message: error.message,
          ...(error.fields ? { fields: error.fields } : {}),
        };
        return errorResponse(error.status, body, requestId);
      }
      console.error(
        JSON.stringify({
          event: "api.unhandled",
          requestId,
          method: request.method,
          path: new URL(request.url).pathname,
          error: error instanceof Error ? error.name : "unknown",
        }),
      );
      return errorResponse(
        500,
        { code: "internal_error", message: "Something went wrong. Try again." },
        requestId,
      );
    }
  };
}
