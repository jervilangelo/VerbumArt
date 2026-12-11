"use client";

import { useActionState, useState } from "react";

import { ActionForm, FormStatus, IDLE, SubmitButton, type ClientActionState } from "@/components/forms";

import { findArtworkAction } from "./actions";

type Result = {
  candidates: number;
  passing: number;
  rejected: number;
  providerErrors: { provider: string; code: string }[];
};

export function FindArtworkForm({
  workspaceId,
  slug,
  quoteId,
}: {
  workspaceId: string;
  slug: string;
  quoteId: string;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(findArtworkAction, IDLE);
  // A fresh idempotency key per attempt; retries of the same submission reuse it.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const result = state.status === "success" ? (state.data as Result) : null;

  return (
    <ActionForm
      action={(formData) => {
        action(formData);
        setRequestKey(crypto.randomUUID());
      }}
      className="grid gap-3"
      data-testid="find-artwork-form"
    >
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <FormStatus state={state} />
      {result ? (
        <p className="text-support" role="status" data-testid="find-artwork-result">
          Ranked {result.candidates} {result.candidates === 1 ? "artwork" : "artworks"}; {result.passing}{" "}
          passed every gate
          {result.rejected ? `; ${result.rejected} excluded for rights, images or duplicates` : ""}.
          {result.providerErrors.length
            ? ` Unavailable: ${result.providerErrors.map((e) => e.provider).join(", ")}.`
            : ""}
        </p>
      ) : null}
      <div>
        <SubmitButton pending={pending} pendingLabel="Searching collections…">
          Find artwork
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
