import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/lib/supabase/database.types";

/**
 * Cross-tenant denial, role escalation and last-owner protection through the Supabase Data API
 * (PostgREST) with real user sessions: what a signed-in attacker could try without our app.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const enabled = Boolean(url && key && process.env.INTEGRATION === "1");

type Client = SupabaseClient<Database>;
const run = Date.now().toString(36);
const PASSWORD = "integration-password-1234";

async function signUp(label: string): Promise<{ client: Client; id: string; email: string }> {
  const client = createClient<Database>(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = `${label}-${run}@verbumart.test`;
  const { data, error } = await client.auth.signUp({ email, password: PASSWORD });
  if (error || !data.session || !data.user)
    throw new Error(`sign-up failed for ${label}: ${error?.message ?? "no session"}`);
  return { client, id: data.user.id, email };
}

describe.skipIf(!enabled)("Data API tenant isolation", () => {
  let owner: Awaited<ReturnType<typeof signUp>>;
  let editor: Awaited<ReturnType<typeof signUp>>;
  let outsider: Awaited<ReturnType<typeof signUp>>;
  let workspaceId: string;
  let editorMemberId: string;
  let ownerMemberId: string;

  beforeAll(async () => {
    [owner, editor, outsider] = await Promise.all([signUp("owner"), signUp("editor"), signUp("outsider")]);

    const created = await owner.client.rpc("create_workspace", {
      p_name: "Integration",
      p_slug: `integration-${run}`,
      p_timezone: "Asia/Manila",
    });
    expect(created.error).toBeNull();
    workspaceId = created.data!.id;

    const invite = await owner.client.rpc("create_invite", {
      p_workspace_id: workspaceId,
      p_email: editor.email,
      p_role: "editor",
      p_can_publish: false,
    });
    expect(invite.error).toBeNull();
    const accepted = await editor.client.rpc("accept_invite", { p_token: invite.data![0]!.token });
    expect(accepted.error).toBeNull();

    const members = await owner.client
      .from("workspace_members")
      .select("id, user_id")
      .eq("workspace_id", workspaceId);
    editorMemberId = members.data!.find((m) => m.user_id === editor.id)!.id;
    ownerMemberId = members.data!.find((m) => m.user_id === owner.id)!.id;
  });

  it("hides every row of another workspace from an outsider", async () => {
    const c = outsider.client;
    const results = {
      workspaces: await c.from("workspaces").select("id").eq("id", workspaceId),
      workspace_members: await c.from("workspace_members").select("id").eq("workspace_id", workspaceId),
      branding_configs: await c.from("branding_configs").select("id").eq("workspace_id", workspaceId),
      execution_logs: await c.from("execution_logs").select("id").eq("workspace_id", workspaceId),
      asset_uploads: await c.from("asset_uploads").select("id").eq("workspace_id", workspaceId),
    };
    for (const [table, { data, error }] of Object.entries(results)) {
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }
    const profiles = await outsider.client.from("profiles").select("id").in("id", [owner.id, editor.id]);
    expect(profiles.data).toEqual([]);
  });

  it("returns 404 for RPCs on another workspace, revealing nothing", async () => {
    const result = await outsider.client.rpc("update_workspace", {
      p_workspace_id: workspaceId,
      p_expected_version: 1,
      p_name: "Hijacked",
      p_timezone: "UTC",
    });
    expect(result.status).toBe(404);
    expect(result.error?.message).toBe("workspace_not_found");
  });

  it("blocks direct table writes for every role", async () => {
    const insert = await owner.client
      .from("workspace_members")
      .insert({ workspace_id: workspaceId, user_id: outsider.id, role: "owner" });
    expect(insert.error?.code).toBe("42501");
    const update = await editor.client
      .from("workspace_members")
      .update({ role: "owner" })
      .eq("id", editorMemberId);
    expect(update.error?.code).toBe("42501");
    const del = await owner.client.from("workspaces").delete().eq("id", workspaceId);
    expect(del.error?.code).toBe("42501");
  });

  it("rejects role escalation by the editor", async () => {
    const self = await editor.client.rpc("update_member", {
      p_member_id: editorMemberId,
      p_role: "owner",
      p_can_publish: false,
      p_expected_version: 1,
    });
    expect(self.status).toBe(403);
    const invite = await editor.client.rpc("create_invite", {
      p_workspace_id: workspaceId,
      p_email: outsider.email,
      p_role: "owner",
      p_can_publish: false,
    });
    expect(invite.status).toBe(403);
  });

  it("protects the last owner", async () => {
    const leave = await owner.client.rpc("remove_member", { p_member_id: ownerMemberId });
    expect(leave.status).toBe(409);
    expect(leave.error?.message).toBe("last_owner");
  });

  it("never exposes invitation token digests", async () => {
    const result = await owner.client
      .from("workspace_invites")
      .select("token_digest")
      .eq("workspace_id", workspaceId);
    expect(result.error?.code).toBe("42501");
  });

  it("refuses anonymous access", async () => {
    const anon = createClient<Database>(url!, key!, { auth: { persistSession: false } });
    const read = await anon.from("workspaces").select("id");
    expect(read.error?.code).toBe("42501");
    const rpc = await anon.rpc("create_workspace", { p_name: "x", p_slug: `anon-${run}`, p_timezone: "UTC" });
    expect(rpc.error).not.toBeNull();
  });

  it("keeps storage objects private to members", async () => {
    const reservation = await owner.client.rpc("reserve_asset_upload", {
      p_workspace_id: workspaceId,
      p_purpose: "logo",
      p_content_type: "image/png",
      p_size_bytes: 67,
      p_sha256: "0".repeat(64),
    });
    expect(reservation.error).toBeNull();
    const path = reservation.data!.object_path;

    const stolen = await outsider.client.storage.from("workspace-assets").createSignedUploadUrl(path);
    expect(stolen.error).not.toBeNull();
    const wrongPath = await owner.client.storage
      .from("workspace-assets")
      .upload(
        `${workspaceId}/${crypto.randomUUID()}/x.png`,
        new Blob([new Uint8Array(4)], { type: "image/png" }),
      );
    expect(wrongPath.error).not.toBeNull();
  });
});
