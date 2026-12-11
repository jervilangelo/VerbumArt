"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { findArtworkForQuote } from "@/lib/artwork/service";
import { requirePageUser } from "@/lib/auth/session";
import { formValues, parseForm, runAction, type ActionState } from "@/lib/forms/action-state";
import { requireMembership } from "@/lib/workspaces/service";

const input = z.object({
  workspaceId: z.uuid(),
  slug: z.string().min(1).max(64),
  quoteId: z.uuid(),
  requestKey: z.uuid(),
});

export async function findArtworkAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { workspaceId, slug, quoteId, requestKey } = parseForm(input, formValues(formData));
    const { supabase, user } = await requirePageUser(`/w/${slug}/quotes/${quoteId}`);
    await requireMembership(supabase, user.id, workspaceId);
    return findArtworkForQuote(supabase, workspaceId, quoteId, requestKey);
  });
  if (result.status === "success") refresh();
  return result;
}
