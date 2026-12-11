"use client";

import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";

import { ActionForm, FormStatus, IDLE, SubmitButton, type ClientActionState } from "@/components/forms";
import { Button } from "@/components/ui/button";

import { acceptInviteAction } from "../workspaces/actions";

const STORAGE_KEY = "verbumart.pendingInvite";
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/**
 * The token travels in the URL fragment, so it never reaches servers or logs. It is kept in
 * sessionStorage (cleared with the tab) while the visitor signs in, and removed from the address
 * bar. Tokens are single use, so a stale copy cannot grant anything.
 */
function readToken(): string | null {
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (fromHash && TOKEN.test(fromHash)) {
    sessionStorage.setItem(STORAGE_KEY, fromHash);
    history.replaceState(null, "", window.location.pathname);
    return fromHash;
  }
  const stored = sessionStorage.getItem(STORAGE_KEY);
  return stored && TOKEN.test(stored) ? stored : null;
}

const noop = () => () => {};

export function AcceptInvite({ signedIn, email }: { signedIn: boolean; email: string | null }) {
  const token = useSyncExternalStore(noop, readToken, () => null);
  const [state, action, pending] = useActionState<ClientActionState, FormData>(acceptInviteAction, IDLE);

  if (token === null) {
    return (
      <p className="text-muted-foreground" role="status">
        This page needs an invitation link. Open the full link you received, or ask for a new one.
      </p>
    );
  }

  if (!signedIn) {
    return (
      <div className="grid gap-4">
        <p className="text-muted-foreground">Sign in with the email address the invitation was sent to.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/auth?next=%2Finvite">Sign in to accept</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/auth?mode=signup&next=%2Finvite">Create an account</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ActionForm action={action} className="grid gap-5">
      <input type="hidden" name="token" value={token} />
      <FormStatus state={state} />
      <p className="text-muted-foreground">
        You are signed in as <span className="font-semibold text-foreground">{email ?? "this account"}</span>.
        The invitation must have been sent to this address.
      </p>
      <div>
        <SubmitButton pending={pending} pendingLabel="Joining…" size="lg">
          Accept invitation
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
