"use server";

import { refresh } from "next/cache";

import { requirePageUser } from "@/lib/auth/session";
import { formValues, parseForm, runAction, type ActionState } from "@/lib/forms/action-state";
import { updateProfileInput } from "@/lib/workspaces/schemas";
import { updateProfile } from "@/lib/workspaces/service";

export async function updateProfileAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase } = await requirePageUser("/account");
    const values = formValues(formData);
    await updateProfile(
      supabase,
      parseForm(updateProfileInput, { ...values, version: Number(values.version) }),
    );
  }, "Profile saved.");
  if (result.status === "success") refresh();
  return result;
}
