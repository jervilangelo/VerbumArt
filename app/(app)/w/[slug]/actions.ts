"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requirePageUser } from "@/lib/auth/session";
import { formValues, parseForm, runAction, type ActionState } from "@/lib/forms/action-state";
import { ApiError } from "@/lib/http/errors";
import { requestOrigin } from "@/lib/http/origin";
import {
  activateBrandingInput,
  brandingInput,
  createInviteInput,
  deleteWorkspaceInput,
  updateMemberInput,
  updateWorkspaceInput,
  uploadReservationInput,
} from "@/lib/workspaces/schemas";
import {
  activateBranding,
  completeUpload,
  createBrandingRevision,
  createInvite,
  deleteWorkspace,
  inviteUrl,
  removeMember,
  requireMembership,
  reserveUpload,
  revokeInvite,
  updateMember,
  updateWorkspace,
  type UploadReservation,
} from "@/lib/workspaces/service";

/**
 * Workspace server actions. Each resolves the caller's membership (404 when invisible) and calls
 * the same domain service as the REST API; the database RPCs make every authorization decision.
 */

const scope = z.object({ workspaceId: z.uuid(), slug: z.string().min(1).max(64) });

async function context(formData: FormData) {
  const { workspaceId, slug } = parseForm(scope, formValues(formData));
  const { supabase, user } = await requirePageUser(`/w/${slug}`);
  const membership = await requireMembership(supabase, user.id, workspaceId);
  return { supabase, user, membership, workspaceId };
}

const id = (formData: FormData, name: string) => {
  const parsed = z.uuid().safeParse(formData.get(name));
  if (!parsed.success) throw new ApiError(404, "not_found", "That item no longer exists.");
  return parsed.data;
};

const num = (formData: FormData, name: string) => Number(formData.get(name));

export async function updateWorkspaceAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const values = formValues(formData);
    await updateWorkspace(
      supabase,
      workspaceId,
      parseForm(updateWorkspaceInput, {
        name: values.name,
        timezone: values.timezone,
        version: num(formData, "version"),
      }),
    );
  }, "Settings saved.");
  if (result.status === "success") refresh();
  return result;
}

export async function deleteWorkspaceAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const { confirmSlug } = parseForm(deleteWorkspaceInput, {
      confirmSlug: formData.get("confirmSlug") ?? "",
    });
    await deleteWorkspace(supabase, workspaceId, confirmSlug);
  });
  if (result.status === "success") redirect("/workspaces");
  return result;
}

export async function updateMemberAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    await updateMember(
      supabase,
      workspaceId,
      id(formData, "memberId"),
      parseForm(updateMemberInput, {
        role: formData.get("role"),
        canPublish: formData.get("canPublish") === "on",
        version: num(formData, "version"),
      }),
    );
  }, "Member updated.");
  if (result.status === "success") refresh();
  return result;
}

export async function removeMemberAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  let left: boolean = false;
  const result = await runAction(async () => {
    const { supabase, workspaceId, membership } = await context(formData);
    const memberId = id(formData, "memberId");
    await removeMember(supabase, workspaceId, memberId);
    left = memberId === membership.memberId;
  }, "Member removed.");
  if (left) redirect("/workspaces");
  if (result.status === "success") refresh();
  return result;
}

export async function createInviteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const invite = await createInvite(
      supabase,
      workspaceId,
      parseForm(createInviteInput, {
        email: formData.get("email"),
        role: formData.get("role"),
        canPublish: formData.get("canPublish") === "on",
      }),
    );
    return {
      url: inviteUrl(await requestOrigin(), invite.token),
      emailHint: invite.emailHint,
      expiresAt: invite.expiresAt,
    };
  }, "Invitation created. Copy the link below and send it to them.");
  if (result.status === "success") refresh();
  return result;
}

export async function revokeInviteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    await revokeInvite(supabase, workspaceId, id(formData, "inviteId"));
  }, "Invitation revoked.");
  if (result.status === "success") refresh();
  return result;
}

export async function createBrandingAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const text = String(formData.get("watermarkText") ?? "").trim();
    const accent = String(formData.get("accent") ?? "").trim();
    const logo = String(formData.get("logoUploadId") ?? "").trim();
    const input = parseForm(brandingInput, {
      palette: { ink: formData.get("ink"), paper: formData.get("paper"), ...(accent ? { accent } : {}) },
      typography: { quote: formData.get("quoteFont"), attribution: formData.get("attributionFont") },
      watermark: { position: formData.get("watermarkPosition"), ...(text ? { text } : {}) },
      logoUploadId: logo || null,
    });
    const revision = await createBrandingRevision(supabase, workspaceId, input);
    return { revision: revision.revision };
  }, "Branding revision saved. An admin can make it active.");
  if (result.status === "success") refresh();
  return result;
}

export async function activateBrandingAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const { policyVersion } = parseForm(activateBrandingInput, {
      policyVersion: num(formData, "policyVersion"),
    });
    await activateBranding(supabase, workspaceId, id(formData, "brandingId"), policyVersion);
  }, "Branding activated.");
  if (result.status === "success") refresh();
  return result;
}

/** Step 1 of a logo upload: reserve, and receive a signed URL for exactly that object. */
export async function reserveLogoUploadAction(input: {
  workspaceId: string;
  slug: string;
  contentType: string;
  size: number;
  sha256: string;
}): Promise<ActionState<UploadReservation>> {
  return runAction(async () => {
    const formData = new FormData();
    formData.set("workspaceId", input.workspaceId);
    formData.set("slug", input.slug);
    const { supabase, workspaceId } = await context(formData);
    const reservation = parseForm(uploadReservationInput, {
      purpose: "logo",
      contentType: input.contentType,
      size: input.size,
      sha256: input.sha256,
    });
    return reserveUpload(supabase, workspaceId, reservation);
  });
}

/** Step 3: verify the uploaded bytes before they can be used in a revision. */
export async function completeLogoUploadAction(input: {
  workspaceId: string;
  slug: string;
  uploadId: string;
}): Promise<ActionState<{ uploadId: string }>> {
  return runAction(async () => {
    const formData = new FormData();
    formData.set("workspaceId", input.workspaceId);
    formData.set("slug", input.slug);
    formData.set("uploadId", input.uploadId);
    const { supabase, workspaceId } = await context(formData);
    const { uploadId } = await completeUpload(supabase, workspaceId, id(formData, "uploadId"));
    return { uploadId };
  });
}
