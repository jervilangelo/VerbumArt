import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";

import { toWorkspacePolicy, workspaceConfigSchema } from "@/lib/workspace-config/schema";
import { parseWorkspaceConfig, seedSql } from "@/lib/workspace-config/seed";

const SOURCE = "profiles/the-bruised-pilgrim/workspace.yaml";
const yamlText = readFileSync(SOURCE, "utf8");

describe("pilot workspace profile", () => {
  it("validates against the schema version 1 contract", () => {
    const config = parseWorkspaceConfig(yamlText);
    expect(config.workspace).toEqual({
      slug: "the-bruised-pilgrim",
      name: "The Bruised Pilgrim",
      timezone: "Asia/Manila",
    });
    expect(config.publishing.enabled).toBe(false);
  });

  it("keeps the committed seed in sync with the profile (run pnpm seed:generate)", () => {
    expect(readFileSync("supabase/seed.sql", "utf8")).toBe(seedSql(parseWorkspaceConfig(yamlText), SOURCE));
  });

  it("forces publishing off on import even if the profile enables it", () => {
    const raw = parse(yamlText);
    raw.publishing.enabled = true;
    expect(toWorkspacePolicy(workspaceConfigSchema.parse(raw)).publishing.enabled).toBe(false);
  });

  it("rejects unknown keys, secrets-shaped values and bad types", () => {
    const raw = parse(yamlText);
    expect(workspaceConfigSchema.safeParse({ ...raw, secretKey: "x" }).success).toBe(false);
    expect(workspaceConfigSchema.safeParse({ ...raw, schemaVersion: 2 }).success).toBe(false);
    expect(
      workspaceConfigSchema.safeParse({ ...raw, ai: { ...raw.ai, credentialRef: "sk-live ABC/123" } })
        .success,
    ).toBe(false);
    expect(
      workspaceConfigSchema.safeParse({
        ...raw,
        quotes: { ...raw.quotes, providers: [{ id: "x", url: "http://x.test", access: "manual" }] },
      }).success,
    ).toBe(false);
    expect(
      workspaceConfigSchema.safeParse(parse(stringify({ ...raw, usage: { ...raw.usage, maxBatchSize: 50 } })))
        .success,
    ).toBe(false);
  });

  it("escapes SQL literals in generated seeds", () => {
    const config = parseWorkspaceConfig(yamlText);
    const sql = seedSql({ ...config, workspace: { ...config.workspace, name: "O'Brien Press" } }, SOURCE);
    expect(sql).toContain("'O''Brien Press'");
  });
});
