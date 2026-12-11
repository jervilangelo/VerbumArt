import { describe, expect, it } from "vitest";

import { safeRedirectPath } from "@/lib/auth/redirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/workspaces", "/workspaces"],
    ["/w/alpha-press/settings?tab=1#top", "/w/alpha-press/settings?tab=1#top"],
    ["/invite", "/invite"],
  ])("keeps local path %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    "workspaces",
    "//evil.example/path",
    "/\\evil.example",
    "https://evil.example/",
    "javascript:alert(1)",
    "/ok\nLocation: https://evil.example",
    "/api/v1/auth/callback?next=/",
    `/${"a".repeat(600)}`,
  ])("falls back for unsafe value %j", (input) => {
    expect(safeRedirectPath(input)).toBe("/workspaces");
  });

  it("keeps percent-encoded control characters encoded, so they cannot split headers", () => {
    const result = safeRedirectPath("/%0d%0aSet-Cookie:x");
    expect(result).toBe("/%0d%0aSet-Cookie:x");
    expect(result).not.toMatch(/[\r\n]/);
  });

  it("uses the provided fallback", () => {
    expect(safeRedirectPath("//x", "/auth")).toBe("/auth");
  });
});
