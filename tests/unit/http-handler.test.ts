import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ApiError, fromPostgrestError } from "@/lib/http/errors";
import { MAX_JSON_BYTES, apiRoute, isSameOriginRequest, parseIdParam, readJson } from "@/lib/http/handler";

const URL_BASE = "https://verbumart.example/api/v1/workspaces";

const jsonRequest = (body: string, headers: Record<string, string> = {}) =>
  new Request(URL_BASE, {
    method: "POST",
    body,
    headers: { "content-type": "application/json", ...headers },
  });

describe("isSameOriginRequest", () => {
  it("accepts a matching Origin header", () => {
    expect(isSameOriginRequest(jsonRequest("{}", { origin: "https://verbumart.example" }))).toBe(true);
  });

  it("rejects other origins and missing signals", () => {
    expect(isSameOriginRequest(jsonRequest("{}", { origin: "https://evil.example" }))).toBe(false);
    expect(isSameOriginRequest(jsonRequest("{}"))).toBe(false);
    expect(isSameOriginRequest(jsonRequest("{}", { "sec-fetch-site": "cross-site" }))).toBe(false);
  });

  it("accepts the public host when the server sees an internal URL", () => {
    const request = new Request("http://localhost:3000/api/v1/workspaces", {
      method: "POST",
      headers: {
        origin: "https://verbumart.vercel.app",
        "x-forwarded-host": "verbumart.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    expect(isSameOriginRequest(request)).toBe(true);
    const forged = new Request("http://localhost:3000/api/v1/workspaces", {
      method: "POST",
      headers: { origin: "https://evil.example", host: "localhost:3000" },
    });
    expect(isSameOriginRequest(forged)).toBe(false);
  });

  it("accepts Sec-Fetch-Site same-origin when Origin is absent", () => {
    expect(isSameOriginRequest(jsonRequest("{}", { "sec-fetch-site": "same-origin" }))).toBe(true);
  });
});

describe("readJson", () => {
  const schema = z.strictObject({ name: z.string().min(1) });

  it("parses a valid strict body", async () => {
    await expect(readJson(jsonRequest('{"name":"Alpha"}'), schema)).resolves.toEqual({ name: "Alpha" });
  });

  it("rejects unknown keys with field details", async () => {
    const error = await readJson(jsonRequest('{"name":"A","admin":true}'), schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: "invalid_parameters" });
  });

  it("rejects bodies over 64 KiB, declared or actual", async () => {
    const big = JSON.stringify({ name: "x".repeat(MAX_JSON_BYTES) });
    await expect(readJson(jsonRequest(big), schema)).rejects.toMatchObject({ code: "body_too_large" });
    await expect(
      readJson(jsonRequest("{}", { "content-length": String(MAX_JSON_BYTES + 1) }), schema),
    ).rejects.toMatchObject({ code: "body_too_large" });
  });

  it("rejects malformed JSON and other content types", async () => {
    await expect(readJson(jsonRequest("{"), schema)).rejects.toMatchObject({ code: "invalid_json" });
    const form = new Request(URL_BASE, {
      method: "POST",
      body: "a=b",
      headers: { "content-type": "text/plain" },
    });
    await expect(readJson(form, schema)).rejects.toMatchObject({ status: 400 });
  });
});

describe("parseIdParam", () => {
  it("treats malformed ids as not found", () => {
    expect(() => parseIdParam("not-a-uuid")).toThrow(ApiError);
    expect(parseIdParam("00000000-0000-4000-8000-000000000001")).toBe("00000000-0000-4000-8000-000000000001");
  });
});

describe("fromPostgrestError", () => {
  it("maps PT status codes raised by RPCs", () => {
    const error = fromPostgrestError({
      code: "PT409",
      message: "last_owner",
      details: "A workspace must keep an owner.",
    });
    expect(error).toMatchObject({
      status: 409,
      code: "last_owner",
      message: "A workspace must keep an owner.",
    });
  });

  it("maps privilege errors to 403 and hides everything else", () => {
    expect(fromPostgrestError({ code: "42501", message: "permission denied for table x" })).toMatchObject({
      status: 403,
      code: "forbidden",
    });
    const internal = fromPostgrestError({
      code: "23505",
      message: "duplicate key value violates unique constraint",
    });
    expect(internal).toMatchObject({ status: 500, code: "internal_error" });
    expect(internal.message).not.toContain("duplicate");
  });

  it("does not trust non-code messages on PT errors", () => {
    expect(fromPostgrestError({ code: "PT400", message: "Some Text With Spaces" })).toMatchObject({
      status: 500,
    });
  });
});

describe("apiRoute", () => {
  it("refuses cross-origin mutations before running the handler", async () => {
    const handler = vi.fn(async () => new Response("ran"));
    const response = await apiRoute(handler)(jsonRequest("{}", { origin: "https://evil.example" }), {});
    expect(response.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      error: { code: "cross_origin", requestId: expect.any(String) },
    });
  });

  it("renders ApiError in the §8 envelope with no-store", async () => {
    const route = apiRoute(async () => {
      throw new ApiError(409, "version_conflict", "Changed.", { version: "stale" });
    });
    const response = await route(new Request(URL_BASE), {});
    expect(response.status).toBe(409);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({
      error: {
        code: "version_conflict",
        message: "Changed.",
        fields: { version: "stale" },
        requestId: expect.any(String),
      },
    });
  });

  it("hides unexpected errors behind a 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const route = apiRoute(async () => {
      throw new Error("database password is hunter2");
    });
    const response = await route(new Request(URL_BASE), {});
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("hunter2");
  });
});
