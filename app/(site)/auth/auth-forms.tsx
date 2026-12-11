"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  ActionForm,
  Field,
  FormStatus,
  IDLE,
  SubmitButton,
  fieldError,
  type ClientActionState,
} from "@/components/forms";

import { requestResetAction, signInAction, signUpAction, updatePasswordAction } from "./actions";

export type AuthMode = "signin" | "signup" | "reset" | "reauth";

const MIN = 12;

function modeHref(mode: AuthMode, next: string) {
  return `/auth?mode=${mode}&next=${encodeURIComponent(next)}`;
}

export function SignInForm({ next, reauth = false }: { next: string; reauth?: boolean }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(signInAction, IDLE);
  return (
    <ActionForm action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormStatus state={state} />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        error={fieldError(state, "email")}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={fieldError(state, "password")}
      />
      <SubmitButton pending={pending} pendingLabel="Signing in…" size="lg">
        {reauth ? "Confirm and continue" : "Sign in"}
      </SubmitButton>
      {reauth ? null : (
        <p className="text-support text-muted-foreground">
          <Link className="text-primary underline underline-offset-4" href={modeHref("reset", next)}>
            Forgot your password?
          </Link>
        </p>
      )}
    </ActionForm>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(signUpAction, IDLE);
  if (state.status === "success") return <FormStatus state={state} />;
  return (
    <ActionForm action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormStatus state={state} />
      <Field
        label="Your name"
        name="displayName"
        autoComplete="name"
        required
        maxLength={80}
        error={fieldError(state, "displayName")}
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        error={fieldError(state, "email")}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN}
        hint={`At least ${MIN} characters. A short phrase works well.`}
        error={fieldError(state, "password")}
      />
      <SubmitButton pending={pending} pendingLabel="Creating account…" size="lg">
        Create account
      </SubmitButton>
    </ActionForm>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(requestResetAction, IDLE);
  return (
    <ActionForm action={action} className="grid gap-5" noValidate>
      <FormStatus state={state} />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        error={fieldError(state, "email")}
      />
      <SubmitButton pending={pending} pendingLabel="Sending…" size="lg">
        Send reset link
      </SubmitButton>
    </ActionForm>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(updatePasswordAction, IDLE);
  return (
    <ActionForm action={action} className="grid gap-5" noValidate>
      <FormStatus state={state} />
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN}
        hint={`At least ${MIN} characters.`}
        error={fieldError(state, "password")}
      />
      <Field
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={fieldError(state, "confirm")}
      />
      <SubmitButton pending={pending} size="lg">
        Save password
      </SubmitButton>
    </ActionForm>
  );
}

export function ModeLinks({ mode, next }: { mode: AuthMode; next: string }) {
  if (mode === "reauth") return null;
  return (
    <p className="mt-8 border-t pt-6 text-support text-muted-foreground">
      {mode === "signin" ? (
        <>
          New to VerbumArt?{" "}
          <Link
            className="font-semibold text-primary underline underline-offset-4"
            href={modeHref("signup", next)}
          >
            Create an account
          </Link>
        </>
      ) : (
        <>
          Already have an account?{" "}
          <Link
            className="font-semibold text-primary underline underline-offset-4"
            href={modeHref("signin", next)}
          >
            Sign in
          </Link>
        </>
      )}
    </p>
  );
}
