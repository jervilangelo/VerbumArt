"use server";

import { redirect } from "next/navigation";

import { requirePageUser } from "@/lib/auth/session";
import { formValues, parseForm, runAction, type ActionState } from "@/lib/forms/action-state";
import { acceptInviteInput, createWorkspaceInput } from "@/lib/workspaces/schemas";
import { acceptInvite, createWorkspace } from "@/lib/workspaces/service";

export async function createWorkspaceAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let slug: string | null = null;
  const result = await runAction(async () => {
    const { supabase } = await requirePageUser("/workspaces");
    const input = parseForm(createWorkspaceInput, formValues(formData));
    slug = (await createWorkspace(supabase, input)).slug;
  });
  if (slug) redirect(`/w/${slug}`);
  return result;
}

export async function acceptInviteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  let slug: string | null = null;
  const result = await runAction(async () => {
    const { supabase } = await requirePageUser("/invite");
    const { token } = parseForm(acceptInviteInput, formValues(formData));
    slug = (await acceptInvite(supabase, token)).slug;
  });
  if (slug) redirect(`/w/${slug}?welcome=1`);
  return result;
}
