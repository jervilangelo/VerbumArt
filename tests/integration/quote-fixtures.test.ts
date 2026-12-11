import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

import { blockReasons } from "@/lib/quotes/eligibility";
import { QUOTE_FIXTURES, type QuoteFixture } from "@/lib/quotes/fixtures";
import { fingerprint } from "@/lib/quotes/normalize";
import { buildVerification, verificationInput } from "@/lib/quotes/verification";
import type { Database, Json } from "@/lib/supabase/database.types";

/**
 * Runs every Phase 3 fixture through the real database: TypeScript and SQL must agree on
 * fingerprints, verification statuses and eligibility block reasons.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const enabled = Boolean(url && key && process.env.INTEGRATION === "1");
const run = Date.now().toString(36);

type Client = SupabaseClient<Database>;
/** Generated RPC types are non-null; the functions accept SQL NULL where the migration allows. */
const SQL_NULL = null as unknown as string;

describe.skipIf(!enabled)("quotation fixtures through the database", () => {
  let client: Client;
  let workspaceId: string;
  let manualSourceId: string;
  const created = new Map<string, { id: string; hash: string }>();
  const errors = new Map<string, string>();

  async function newSource(name: string): Promise<string> {
    const { data, error } = await client.rpc("create_quotation_source", {
      p_workspace_id: workspaceId,
      p_name: name,
      p_adapter: "manual",
      p_base_url: SQL_NULL,
      p_access_mode: "manual",
      p_permissions: { automatedAccess: "unknown", reuse: "unknown" },
    });
    if (error) throw new Error(error.message);
    return data.id;
  }

  async function runFixture(fixture: QuoteFixture) {
    const sourceId =
      fixture.action === "disable_source" ? await newSource(`Disabled ${fixture.id}`) : manualSourceId;
    const c = fixture.candidate;
    const insert = await client.rpc("create_quotation", {
      p_workspace_id: workspaceId,
      p_source_id: sourceId,
      p_raw_text: c.rawText,
      p_claimed_author: c.claimedAuthor,
      ...(c.work ? { p_work: c.work } : {}),
      ...(c.edition ? { p_edition: c.edition } : {}),
      ...(c.locator ? { p_locator: c.locator } : {}),
      ...(c.sourceUrl ? { p_source_url: c.sourceUrl } : {}),
      p_external_key: c.externalKey,
      p_language: c.language,
      p_topics: c.topics,
      p_retrieved_at: c.retrievedAt,
    });
    if (insert.error) {
      errors.set(fixture.id, insert.error.message);
      return;
    }
    created.set(fixture.id, { id: insert.data.id, hash: insert.data.normalized_hash });

    if (fixture.verification) {
      const record = buildVerification(
        { rawText: c.rawText, claimedAuthor: c.claimedAuthor, work: c.work },
        verificationInput.parse(fixture.verification),
      );
      const verified = await client.rpc("record_quote_verification", {
        p_quote_id: insert.data.id,
        p_status: record.status,
        p_display_text: record.displayText ?? SQL_NULL,
        p_citation: record.citation as Json,
        p_evidence: record.evidence as Json,
        p_reuse_status: record.reuseStatus,
        p_scope: record.scope as Json,
        p_verifier_version: record.verifierVersion,
      });
      if (verified.error) throw new Error(`${fixture.id}: ${verified.error.message}`);
    }

    if (fixture.action === "retire") {
      const { error } = await client.rpc("retire_quotation", {
        p_quote_id: insert.data.id,
        p_reason: "editorial",
      });
      if (error) throw new Error(error.message);
    }
    if (fixture.action === "revise") {
      const { error } = await client.rpc("revise_quotation", {
        p_quote_id: insert.data.id,
        p_raw_text: `${c.rawText} (revised)`,
        p_claimed_author: c.claimedAuthor,
      });
      if (error) throw new Error(error.message);
    }
    if (fixture.action === "disable_source") {
      const { error } = await client.rpc("update_quotation_source", {
        p_source_id: sourceId,
        p_expected_version: 1,
        p_name: `Disabled ${fixture.id}`,
        p_base_url: SQL_NULL,
        p_access_mode: "manual",
        p_permissions: { automatedAccess: "unknown", reuse: "unknown" },
        p_enabled: false,
      });
      if (error) throw new Error(error.message);
    }
  }

  beforeAll(async () => {
    client = createClient<Database>(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
    const signUp = await client.auth.signUp({
      email: `fixtures-${run}@verbumart.test`,
      password: "integration-password-1234",
    });
    if (signUp.error) throw new Error(signUp.error.message);
    const ws = await client.rpc("create_workspace", {
      p_name: "Fixtures",
      p_slug: `fixtures-${run}`,
      p_timezone: "UTC",
    });
    if (ws.error) throw new Error(ws.error.message);
    workspaceId = ws.data.id;
    const source = await client
      .from("quotation_sources")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("name", "Manual entry")
      .single();
    manualSourceId = source.data!.id;
    for (const fixture of QUOTE_FIXTURES) await runFixture(fixture);
  });

  it("stores the same fingerprint TypeScript computes", () => {
    for (const [id, row] of created) {
      expect(row.hash, id).toBe(fingerprint(QUOTE_FIXTURES.find((f) => f.id === id)!.candidate.rawText));
    }
  });

  it("rejects fixtures that must not be created", () => {
    for (const fixture of QUOTE_FIXTURES.filter((f) => f.expect.createError)) {
      expect(errors.get(fixture.id), fixture.id).toBe(fixture.expect.createError);
    }
    expect([...errors.keys()].sort()).toEqual(
      QUOTE_FIXTURES.filter((f) => f.expect.createError)
        .map((f) => f.id)
        .sort(),
    );
  });

  it.each(QUOTE_FIXTURES.filter((f) => f.expect.reasons))(
    "$id: database eligibility matches TypeScript",
    async (fixture) => {
      const row = created.get(fixture.id)!;
      const { data, error } = await client
        .from("quotation_overview")
        .select("verification_status, block_reasons, eligible")
        .eq("id", row.id)
        .single();
      expect(error).toBeNull();
      expect(data!.block_reasons).toEqual(fixture.expect.reasons);
      expect(data!.eligible).toBe(fixture.expect.eligible);
      if (fixture.expect.status) expect(data!.verification_status).toBe(fixture.expect.status);

      // And the TypeScript mirror reaches the same answer from the stored records.
      const verification = await client
        .from("quotation_verifications")
        .select("status, reuse_status, resolved_citation")
        .eq("quote_id", row.id)
        .order("seq", { ascending: false })
        .limit(1)
        .maybeSingle();
      const quote = await client
        .from("quotations")
        .select("retired_at, retired_reason, source_id")
        .eq("id", row.id)
        .single();
      const successor = await client
        .from("quotations")
        .select("id")
        .eq("supersedes_id", row.id)
        .maybeSingle();
      const source = await client
        .from("quotation_sources")
        .select("enabled")
        .eq("id", quote.data!.source_id)
        .single();
      expect(
        blockReasons({
          retired: quote.data!.retired_at !== null,
          retiredReason: quote.data!.retired_reason,
          superseded: successor.data !== null,
          sourceEnabled: source.data!.enabled,
          verification: verification.data && {
            status: verification.data.status,
            reuseStatus: verification.data.reuse_status,
            citation: verification.data.resolved_citation as never,
          },
        }),
      ).toEqual(fixture.expect.reasons);
    },
  );

  it("flags duplicates by fingerprint", () => {
    expect(created.get("duplicate")!.hash).toBe(created.get("exact-cleared")!.hash);
    expect(created.get("near-duplicate")!.hash).not.toBe(created.get("exact-cleared")!.hash);
  });
});
