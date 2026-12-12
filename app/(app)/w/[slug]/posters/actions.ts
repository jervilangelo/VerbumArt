"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requirePageUser } from "@/lib/auth/session";
import { formValues, parseForm, runAction, type ActionState } from "@/lib/forms/action-state";
import { posterRequestInput, requestPoster } from "@/lib/posters/service";
import { resolveFlag } from "@/lib/quality/service";
import { requireMembership } from "@/lib/workspaces/service";

const scope = z.object({ workspaceId: z.uuid(), slug: z.string().min(1).max(64) });

async function context(formData: FormData) {
  const { workspaceId, slug } = parseForm(scope, formValues(formData));
  const { supabase, user } = await requirePageUser(`/w/${slug}/studio`);
  await requireMembership(supabase, user.id, workspaceId);
  return { supabase, workspaceId, slug };
}

/** Queues a render and goes to the posters page, where its status is shown and polled. */
export async function requestPosterAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  let target: string | null = null;
  const result = await runAction(async () => {
    const { supabase, workspaceId, slug } = await context(formData);
    const input = parseForm(posterRequestInput, {
      matchId: formData.get("matchId"),
      templateId: formData.get("templateId"),
      focus: formData.get("focus") ?? "center",
      requestKey: formData.get("requestKey"),
    });
    await requestPoster(supabase, workspaceId, input);
    target = `/w/${slug}/posters?requested=1`;
  });
  if (target) redirect(target);
  return result;
}

export async function resolveFlagAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const { posterId, flag, evidence } = parseForm(
      z.object({
        posterId: z.uuid(),
        flag: z.string().regex(/^[a-z_]{1,40}$/),
        evidence: z.string().trim().min(10, { error: "Give at least 10 characters of evidence." }).max(2000),
      }),
      formValues(formData),
    );
    return resolveFlag(supabase, workspaceId, posterId, flag, evidence);
  }, "Flag resolved.");
  if (result.status === "success") refresh();
  return result;
}
