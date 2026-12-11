import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { detectImageType, sha256Hex } from "@/lib/assets/signature";
import { FONT_IDS, WATERMARK_POSITIONS } from "@/lib/branding/options";
import {
  ROLES,
  assignableRoles,
  atLeast,
  canManageMember,
  hasPublishCapability,
} from "@/lib/workspaces/roles";
import {
  brandingInput,
  createInviteInput,
  createWorkspaceInput,
  updateMemberInput,
  uploadReservationInput,
} from "@/lib/workspaces/schemas";

const migration = readFileSync("supabase/migrations/20261212000000_identity_and_workspaces.sql", "utf8");

describe("role helpers mirror the database rules", () => {
  it("orders roles", () => {
    expect(atLeast("owner", "admin")).toBe(true);
    expect(atLeast("editor", "admin")).toBe(false);
    expect(ROLES).toEqual(["viewer", "editor", "admin", "owner"]);
  });

  it("grants publisher capability to admins, owners and granted editors only", () => {
    expect(hasPublishCapability("viewer", true)).toBe(false);
    expect(hasPublishCapability("editor", false)).toBe(false);
    expect(hasPublishCapability("editor", true)).toBe(true);
    expect(hasPublishCapability("admin", false)).toBe(true);
    expect(hasPublishCapability("owner", false)).toBe(true);
  });

  it("lets admins manage and assign lower roles only", () => {
    expect(assignableRoles("admin")).toEqual(["viewer", "editor"]);
    expect(assignableRoles("owner")).toEqual(ROLES);
    expect(assignableRoles("editor")).toEqual([]);
    expect(canManageMember("admin", "editor")).toBe(true);
    expect(canManageMember("admin", "admin")).toBe(false);
    expect(canManageMember("admin", "owner")).toBe(false);
    expect(canManageMember("owner", "owner")).toBe(true);
    expect(canManageMember("editor", "viewer")).toBe(false);
  });
});

describe("branding options stay in sync with the database validator", () => {
  it.each(FONT_IDS)("font %s is allowlisted in SQL", (font) => {
    expect(migration).toContain(`'${font}'`);
  });
  it.each(WATERMARK_POSITIONS)("watermark position %s is allowed in SQL", (position) => {
    expect(migration).toContain(`'${position}'`);
  });
});

describe("input schemas", () => {
  it("normalizes and validates workspace creation", () => {
    expect(
      createWorkspaceInput.parse({ name: " Alpha ", slug: "Alpha-Press", timezone: "Asia/Manila" }),
    ).toEqual({
      name: "Alpha",
      slug: "alpha-press",
      timezone: "Asia/Manila",
    });
    expect(createWorkspaceInput.safeParse({ name: "A", slug: "-bad", timezone: "Asia/Manila" }).success).toBe(
      false,
    );
    expect(
      createWorkspaceInput.safeParse({ name: "A", slug: "ok-slug", timezone: "Mars/Base" }).success,
    ).toBe(false);
    expect(
      createWorkspaceInput.safeParse({ name: "A", slug: "ok-slug", timezone: "UTC", extra: 1 }).success,
    ).toBe(false);
  });

  it("allows the publishing grant for editors only", () => {
    expect(updateMemberInput.safeParse({ role: "editor", canPublish: true, version: 1 }).success).toBe(true);
    expect(updateMemberInput.safeParse({ role: "viewer", canPublish: true, version: 1 }).success).toBe(false);
    expect(createInviteInput.safeParse({ email: "a@b.co", role: "admin", canPublish: true }).success).toBe(
      false,
    );
  });

  it("validates branding revisions strictly", () => {
    const valid = {
      palette: { ink: "#201D18", paper: "#F3ECDD" },
      typography: { quote: "lora", attribution: "source-sans-3" },
      watermark: { position: "bottom-right", text: "Alpha" },
    };
    expect(brandingInput.safeParse(valid).success).toBe(true);
    expect(brandingInput.safeParse({ ...valid, palette: { ink: "red", paper: "#FFFFFF" } }).success).toBe(
      false,
    );
    expect(
      brandingInput.safeParse({ ...valid, typography: { quote: "comic-sans", attribution: "lora" } }).success,
    ).toBe(false);
    expect(brandingInput.safeParse({ ...valid, logoUploadId: "not-a-uuid" }).success).toBe(false);
  });

  it("rejects SVG and oversized uploads before reserving", () => {
    const base = { purpose: "logo", contentType: "image/png", size: 1000, sha256: "A".repeat(64) };
    expect(uploadReservationInput.parse(base).sha256).toBe("a".repeat(64));
    expect(uploadReservationInput.safeParse({ ...base, contentType: "image/svg+xml" }).success).toBe(false);
    expect(uploadReservationInput.safeParse({ ...base, size: 3 * 1024 * 1024 }).success).toBe(false);
  });
});

describe("image signatures", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const svg = new TextEncoder().encode(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  );

  it("recognizes allowed raster formats and rejects everything else", () => {
    expect(detectImageType(png)).toBe("image/png");
    expect(detectImageType(jpeg)).toBe("image/jpeg");
    expect(detectImageType(webp)).toBe("image/webp");
    expect(detectImageType(svg)).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });

  it("hashes bytes as lowercase hex SHA-256", async () => {
    await expect(sha256Hex(new TextEncoder().encode("abc"))).resolves.toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
