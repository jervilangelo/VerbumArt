import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { CALLBACK_ERRORS } from "@/lib/auth/errors";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { getOptionalSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/server";

import { ModeLinks, ResetForm, SignInForm, SignUpForm, type AuthMode } from "./auth-forms";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

const COPY: Record<AuthMode, { title: string; intro: string }> = {
  signin: { title: "Sign in", intro: "Welcome back. Sign in to reach your workspaces." },
  signup: {
    title: "Create your account",
    intro: "One account works across every workspace you are invited to.",
  },
  reset: { title: "Reset your password", intro: "We will email you a link to choose a new password." },
  reauth: {
    title: "Confirm it is you",
    intro: "This action needs a recent sign-in. Enter your password again to continue.",
  },
};

function asMode(value: string | string[] | undefined): AuthMode {
  return value === "signup" || value === "reset" || value === "reauth" ? value : "signin";
}

export default async function AuthPage(props: PageProps<"/auth">) {
  const params = await props.searchParams;
  const mode = asMode(params.mode);
  const next = safeRedirectPath(typeof params.next === "string" ? params.next : null);
  const callbackError = typeof params.error === "string" ? CALLBACK_ERRORS[params.error] : undefined;

  const session = await getOptionalSession();
  const configured = isSupabaseConfigured();
  if (session && mode !== "reauth" && mode !== "reset") redirect(next);

  const copy = COPY[mode];
  return (
    <section className="mx-auto w-full max-w-md px-6 py-16 md:py-24" aria-labelledby="auth-title">
      <p className="text-eyebrow text-sienna">Account</p>
      <h1 id="auth-title" className="mt-3 text-page-title">
        {copy.title}
      </h1>
      <p className="mt-3 text-muted-foreground">{copy.intro}</p>

      <div className="mt-8 grid gap-5">
        {callbackError ? (
          <Alert variant="destructive">
            <AlertDescription>{callbackError}</AlertDescription>
          </Alert>
        ) : null}
        {!configured ? (
          <Alert role="status">
            <AlertDescription>Accounts are not available in this environment.</AlertDescription>
          </Alert>
        ) : mode === "signup" ? (
          <SignUpForm next={next} />
        ) : mode === "reset" ? (
          <ResetForm />
        ) : (
          <SignInForm next={next} reauth={mode === "reauth"} />
        )}
      </div>
      <ModeLinks mode={mode} next={next} />
    </section>
  );
}
