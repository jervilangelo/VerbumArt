"use server";

import { redirect } from "next/navigation";

import { fromAuthError } from "@/lib/auth/errors";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { resetInput, signInInput, signUpInput, updatePasswordInput } from "@/lib/auth/schemas";
import { getSessionUser } from "@/lib/auth/session";
import { formValues, parseForm, runAction, type ActionState } from "@/lib/forms/action-state";
import { ApiError } from "@/lib/http/errors";
import { requestOrigin } from "@/lib/http/origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function callbackUrl(origin: string, next: string): string {
  return `${origin}/api/v1/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  let destination = "/workspaces";
  const result = await runAction(async () => {
    const input = parseForm(signInInput, formValues(formData));
    destination = safeRedirectPath(input.next);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });
    if (error) throw fromAuthError(error);
  });
  if (result.status === "success") redirect(destination);
  return result;
}

export async function signUpAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  let destination: string | null = null;
  const result = await runAction(async () => {
    const input = parseForm(signUpInput, formValues(formData));
    const next = safeRedirectPath(input.next);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { display_name: input.displayName },
        emailRedirectTo: callbackUrl(await requestOrigin(), next),
      },
    });
    if (error) throw fromAuthError(error);
    // With email confirmation disabled (local development) a session exists immediately.
    if (data.session) destination = next;
  }, "Check your inbox for a link to confirm your email address. It expires in 24 hours.");
  if (destination) redirect(destination);
  return result;
}

/** Always reports success, so the form does not reveal which addresses have accounts. */
export async function requestResetAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const input = parseForm(resetInput, formValues(formData));
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(input.email, {
      redirectTo: callbackUrl(await requestOrigin(), "/auth/update-password"),
    });
    if (error && (error.status === 429 || error.code?.startsWith("over_"))) throw fromAuthError(error);
  }, "If an account uses that address, a reset link is on its way.");
}

export async function updatePasswordAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const input = parseForm(updatePasswordInput, formValues(formData));
    const supabase = await createSupabaseServerClient();
    if ((await getSessionUser(supabase)) === null) {
      throw new ApiError(401, "unauthenticated", "That reset link has expired. Request a new one.");
    }
    const { error } = await supabase.auth.updateUser({ password: input.password });
    if (error) throw fromAuthError(error);
  });
  if (result.status === "success") redirect("/workspaces");
  return result;
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

/** Ends every session of this account on all devices (§8 Account: sessions). */
export async function signOutEverywhereAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "global" });
  redirect("/auth");
}
