import "server-only";

import { detectImageType, sha256Hex } from "@/lib/assets/signature";
import { ApiError, fromPostgrestError } from "@/lib/http/errors";
import type { Json } from "@/lib/supabase/database.types";
import type { AppSupabaseClient } from "@/lib/supabase/server";
import type { PostgrestSingleResponse } from "@supabase/supabase-js";

import { isRole, type Role } from "./roles";
import type {
  BrandingInput,
  CreateInviteInput,
  CreateWorkspaceInput,
  UpdateMemberInput,
  UpdateProfileInput,
  UpdateWorkspaceInput,
  UploadReservationInput,
} from "./schemas";

/**
 * Workspace domain services. Every call runs as the signed-in user under RLS; the database RPCs
 * make all authorization decisions. These functions validate shapes, call one query or RPC and
 * return safe projections (§8) without internal columns.
 */

export const ASSET_BUCKET = "workspace-assets";
const SIGNED_URL_SECONDS = 300;

export interface WorkspaceView {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  version: number;
  policyVersion: number;
  activeBrandingId: string | null;
  createdAt: string;
}

export interface MembershipView extends WorkspaceView {
  role: Role;
  canPublish: boolean;
  memberId: string;
}

export interface MemberView {
  id: string;
  userId: string;
  displayName: string;
  role: Role;
  canPublish: boolean;
  version: number;
  joinedAt: string;
}

export type InviteStatus = "pending" | "expired" | "accepted" | "revoked";

export interface InviteView {
  id: string;
  emailHint: string;
  role: Role;
  canPublish: boolean;
  status: InviteStatus;
  expiresAt: string;
  createdAt: string;
}

export interface BrandingView {
  id: string;
  revision: number;
  palette: { ink: string; paper: string; accent?: string };
  typography: { quote: string; attribution: string };
  watermark: { text?: string | null; position: string };
  logoUploadId: string | null;
  createdAt: string;
}

export interface ProfileView {
  id: string;
  displayName: string;
  locale: string;
  version: number;
}

type WorkspaceRow = {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  version: number;
  policy_version: number;
  active_branding_id: string | null;
  created_at: string;
};

const WORKSPACE_COLUMNS = "id, slug, name, timezone, version, policy_version, active_branding_id, created_at";

function toWorkspace(row: WorkspaceRow): WorkspaceView {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    timezone: row.timezone,
    version: row.version,
    policyVersion: row.policy_version,
    activeBrandingId: row.active_branding_id,
    createdAt: row.created_at,
  };
}

function toRole(value: string): Role {
  if (!isRole(value)) throw new ApiError(500, "internal_error", "Unexpected role value.");
  return value;
}

function asObject(value: Json): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function toBranding(row: {
  id: string;
  revision: number;
  palette: Json;
  typography: Json;
  watermark: Json;
  logo_upload_id: string | null;
  created_at: string;
}): BrandingView {
  return {
    id: row.id,
    revision: row.revision,
    palette: asObject(row.palette) as BrandingView["palette"],
    typography: asObject(row.typography) as BrandingView["typography"],
    watermark: { position: "none", ...asObject(row.watermark) } as BrandingView["watermark"],
    logoUploadId: row.logo_upload_id,
    createdAt: row.created_at,
  };
}

function check<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw fromPostgrestError(result.error);
  return result.data;
}

// --- Workspaces --------------------------------------------------------------------------------

export async function listMemberships(
  supabase: AppSupabaseClient,
  userId: string,
): Promise<MembershipView[]> {
  const members = check(
    await supabase
      .from("workspace_members")
      .select("id, workspace_id, role, can_publish")
      .eq("user_id", userId),
  );
  if (members.length === 0) return [];

  const workspaces = check(
    await supabase
      .from("workspaces")
      .select(WORKSPACE_COLUMNS)
      .in(
        "id",
        members.map((m) => m.workspace_id),
      )
      .order("name"),
  );
  const byWorkspace = new Map(members.map((m) => [m.workspace_id, m]));
  return workspaces.flatMap((row) => {
    const member = byWorkspace.get(row.id);
    if (!member) return [];
    return [
      { ...toWorkspace(row), role: toRole(member.role), canPublish: member.can_publish, memberId: member.id },
    ];
  });
}

/** The caller's membership of a workspace by id or slug, or null when it is unknown or invisible. */
export async function findMembership(
  supabase: AppSupabaseClient,
  userId: string,
  by: { id: string } | { slug: string },
): Promise<MembershipView | null> {
  const query = supabase.from("workspaces").select(WORKSPACE_COLUMNS);
  const workspace = check(
    await ("id" in by ? query.eq("id", by.id) : query.eq("slug", by.slug)).maybeSingle(),
  );
  if (workspace === null) return null;

  const member = check(
    await supabase
      .from("workspace_members")
      .select("id, role, can_publish")
      .eq("workspace_id", workspace.id)
      .eq("user_id", userId)
      .maybeSingle(),
  );
  if (member === null) return null;
  return {
    ...toWorkspace(workspace),
    role: toRole(member.role),
    canPublish: member.can_publish,
    memberId: member.id,
  };
}

export async function requireMembership(
  supabase: AppSupabaseClient,
  userId: string,
  workspaceId: string,
): Promise<MembershipView> {
  const membership = await findMembership(supabase, userId, { id: workspaceId });
  if (membership === null) throw new ApiError(404, "workspace_not_found", "No such workspace.");
  return membership;
}

export async function createWorkspace(
  supabase: AppSupabaseClient,
  input: CreateWorkspaceInput,
): Promise<WorkspaceView> {
  const row = check(
    await supabase.rpc("create_workspace", {
      p_name: input.name,
      p_slug: input.slug,
      p_timezone: input.timezone,
    }),
  );
  return toWorkspace(row);
}

export async function updateWorkspace(
  supabase: AppSupabaseClient,
  workspaceId: string,
  input: UpdateWorkspaceInput,
): Promise<WorkspaceView> {
  const row = check(
    await supabase.rpc("update_workspace", {
      p_workspace_id: workspaceId,
      p_expected_version: input.version,
      p_name: input.name,
      p_timezone: input.timezone,
    }),
  );
  return toWorkspace(row);
}

export async function deleteWorkspace(supabase: AppSupabaseClient, workspaceId: string, confirmSlug: string) {
  check(await supabase.rpc("delete_workspace", { p_workspace_id: workspaceId, p_confirm_slug: confirmSlug }));
}

// --- Members -----------------------------------------------------------------------------------

export async function listMembers(supabase: AppSupabaseClient, workspaceId: string): Promise<MemberView[]> {
  const members = check(
    await supabase
      .from("workspace_members")
      .select("id, user_id, role, can_publish, version, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at"),
  );
  const profiles = check(
    await supabase
      .from("profiles")
      .select("id, display_name")
      .in(
        "id",
        members.map((m) => m.user_id),
      ),
  );
  const names = new Map(profiles.map((p) => [p.id, p.display_name]));
  return members.map((m) => ({
    id: m.id,
    userId: m.user_id,
    displayName: names.get(m.user_id) ?? "Member",
    role: toRole(m.role),
    canPublish: m.can_publish,
    version: m.version,
    joinedAt: m.created_at,
  }));
}

/** Resolves a member id to its workspace, scoped to a workspace the caller can see. */
async function assertMemberInWorkspace(supabase: AppSupabaseClient, workspaceId: string, memberId: string) {
  const member = check(
    await supabase
      .from("workspace_members")
      .select("id")
      .eq("id", memberId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (member === null) throw new ApiError(404, "member_not_found", "No such member.");
}

export async function updateMember(
  supabase: AppSupabaseClient,
  workspaceId: string,
  memberId: string,
  input: UpdateMemberInput,
): Promise<void> {
  await assertMemberInWorkspace(supabase, workspaceId, memberId);
  check(
    await supabase.rpc("update_member", {
      p_member_id: memberId,
      p_role: input.role,
      p_can_publish: input.canPublish,
      p_expected_version: input.version,
    }),
  );
}

export async function removeMember(supabase: AppSupabaseClient, workspaceId: string, memberId: string) {
  await assertMemberInWorkspace(supabase, workspaceId, memberId);
  check(await supabase.rpc("remove_member", { p_member_id: memberId }));
}

// --- Invitations -------------------------------------------------------------------------------

function inviteStatus(row: {
  consumed_at: string | null;
  revoked_at: string | null;
  expires_at: string;
}): InviteStatus {
  if (row.consumed_at) return "accepted";
  if (row.revoked_at) return "revoked";
  return new Date(row.expires_at).getTime() <= Date.now() ? "expired" : "pending";
}

export async function listInvites(supabase: AppSupabaseClient, workspaceId: string): Promise<InviteView[]> {
  const rows = check(
    await supabase
      .from("workspace_invites")
      .select("id, email_hint, role, can_publish, expires_at, consumed_at, revoked_at, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(50),
  );
  return rows.map((row) => ({
    id: row.id,
    emailHint: row.email_hint,
    role: toRole(row.role),
    canPublish: row.can_publish,
    status: inviteStatus(row),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  }));
}

export interface CreatedInvite {
  id: string;
  /** Shown once. Only its digest is stored. */
  token: string;
  emailHint: string;
  expiresAt: string;
}

export async function createInvite(
  supabase: AppSupabaseClient,
  workspaceId: string,
  input: CreateInviteInput,
): Promise<CreatedInvite> {
  const rows = check(
    await supabase.rpc("create_invite", {
      p_workspace_id: workspaceId,
      p_email: input.email,
      p_role: input.role,
      p_can_publish: input.canPublish,
    }),
  );
  const row = rows[0];
  if (!row) throw new ApiError(500, "internal_error", "The invitation could not be created.");
  return { id: row.invite_id, token: row.token, emailHint: row.email_hint, expiresAt: row.expires_at };
}

export async function revokeInvite(supabase: AppSupabaseClient, workspaceId: string, inviteId: string) {
  const invite = check(
    await supabase
      .from("workspace_invites")
      .select("id")
      .eq("id", inviteId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (invite === null) throw new ApiError(404, "invite_not_found", "No such invitation.");
  check(await supabase.rpc("revoke_invite", { p_invite_id: inviteId }));
}

export async function acceptInvite(
  supabase: AppSupabaseClient,
  token: string,
): Promise<{ workspaceId: string; slug: string; name: string }> {
  const rows = check(await supabase.rpc("accept_invite", { p_token: token }));
  const row = rows[0];
  if (!row) throw new ApiError(500, "internal_error", "The invitation could not be accepted.");
  return { workspaceId: row.workspace_id, slug: row.slug, name: row.name };
}

/** Invitation links carry the token in the fragment, so it never reaches server logs. */
export function inviteUrl(origin: string, token: string): string {
  return `${origin}/invite#token=${token}`;
}

// --- Branding and assets -----------------------------------------------------------------------

export async function listBranding(
  supabase: AppSupabaseClient,
  workspaceId: string,
): Promise<BrandingView[]> {
  const rows = check(
    await supabase
      .from("branding_configs")
      .select("id, revision, palette, typography, watermark, logo_upload_id, created_at")
      .eq("workspace_id", workspaceId)
      .order("revision", { ascending: false })
      .limit(50),
  );
  return rows.map(toBranding);
}

export async function createBrandingRevision(
  supabase: AppSupabaseClient,
  workspaceId: string,
  input: BrandingInput,
): Promise<BrandingView> {
  const watermark = {
    position: input.watermark.position,
    ...(input.watermark.text ? { text: input.watermark.text } : {}),
  };
  const row = check(
    await supabase.rpc("create_branding_revision", {
      p_workspace_id: workspaceId,
      p_palette: input.palette,
      p_typography: input.typography,
      p_watermark: watermark,
      ...(input.logoUploadId ? { p_logo_upload_id: input.logoUploadId } : {}),
    }),
  );
  return toBranding(row);
}

export async function activateBranding(
  supabase: AppSupabaseClient,
  workspaceId: string,
  brandingId: string,
  policyVersion: number,
): Promise<WorkspaceView> {
  const row = check(
    await supabase.rpc("activate_branding", {
      p_workspace_id: workspaceId,
      p_branding_id: brandingId,
      p_expected_policy_version: policyVersion,
    }),
  );
  return toWorkspace(row);
}

/** A five-minute signed URL for a branding logo (§5); never stored. */
export async function signedLogoUrl(
  supabase: AppSupabaseClient,
  workspaceId: string,
  uploadId: string,
): Promise<string | null> {
  const upload = check(
    await supabase
      .from("asset_uploads")
      .select("object_path, status")
      .eq("id", uploadId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (upload === null || upload.status !== "uploaded") return null;
  const { data, error } = await supabase.storage
    .from(ASSET_BUCKET)
    .createSignedUrl(upload.object_path, SIGNED_URL_SECONDS);
  return error ? null : data.signedUrl;
}

export interface UploadReservation {
  uploadId: string;
  path: string;
  signedUploadUrl: string;
  expiresAt: string;
}

export async function reserveUpload(
  supabase: AppSupabaseClient,
  workspaceId: string,
  input: UploadReservationInput,
): Promise<UploadReservation> {
  const upload = check(
    await supabase.rpc("reserve_asset_upload", {
      p_workspace_id: workspaceId,
      p_purpose: input.purpose,
      p_content_type: input.contentType,
      p_size_bytes: input.size,
      p_sha256: input.sha256,
    }),
  );
  // Storage checks the reservation policy when signing, so only the reserving editor can sign.
  const { data, error } = await supabase.storage.from(ASSET_BUCKET).createSignedUploadUrl(upload.object_path);
  if (error) throw new ApiError(503, "storage_unavailable", "Uploads are unavailable right now. Try again.");
  return {
    uploadId: upload.id,
    path: upload.object_path,
    signedUploadUrl: data.signedUrl,
    expiresAt: upload.expires_at,
  };
}

/**
 * Verifies the uploaded bytes (checksum and image signature) before the database marks the upload
 * complete. Mismatches are rejected and cannot be used in branding.
 */
export async function completeUpload(
  supabase: AppSupabaseClient,
  workspaceId: string,
  uploadId: string,
): Promise<{ uploadId: string; status: "uploaded" }> {
  const upload = check(
    await supabase
      .from("asset_uploads")
      .select("id, object_path, content_type, sha256, status")
      .eq("id", uploadId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (upload === null) throw new ApiError(404, "upload_not_found", "No such upload.");
  if (upload.status !== "pending") {
    throw new ApiError(409, "upload_not_pending", "This upload was already completed or rejected.");
  }

  const { data: blob, error } = await supabase.storage.from(ASSET_BUCKET).download(upload.object_path);
  if (error || !blob) throw new ApiError(409, "upload_missing", "The file has not been uploaded yet.");

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const valid = detectImageType(bytes) === upload.content_type && (await sha256Hex(bytes)) === upload.sha256;
  if (!valid) {
    check(await supabase.rpc("reject_asset_upload", { p_upload_id: uploadId }));
    throw new ApiError(422, "upload_invalid", "The file does not match its declared type or checksum.");
  }

  const completed = check(await supabase.rpc("complete_asset_upload", { p_upload_id: uploadId }));
  if (completed.status !== "uploaded") {
    throw new ApiError(422, "upload_invalid", "The file does not match its declared size or type.");
  }
  return { uploadId, status: "uploaded" };
}

// --- Profile -----------------------------------------------------------------------------------

export async function getProfile(supabase: AppSupabaseClient, userId: string): Promise<ProfileView> {
  const row = check(
    await supabase.from("profiles").select("id, display_name, locale, version").eq("id", userId).single(),
  );
  return { id: row.id, displayName: row.display_name, locale: row.locale, version: row.version };
}

export async function updateProfile(
  supabase: AppSupabaseClient,
  input: UpdateProfileInput,
): Promise<ProfileView> {
  const row = check(
    await supabase.rpc("update_profile", {
      p_display_name: input.displayName,
      p_locale: input.locale,
      p_expected_version: input.version,
    }),
  );
  return { id: row.id, displayName: row.display_name, locale: row.locale, version: row.version };
}
