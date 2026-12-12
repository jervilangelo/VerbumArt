"use client";

import { useActionState, useId, useState } from "react";

import {
  ActionForm,
  Field,
  FormStatus,
  IDLE,
  NativeSelect,
  SubmitButton,
  fieldError,
  type ClientActionState,
} from "@/components/forms";

import { requestPosterAction, resolveFlagAction } from "../actions";

/** Queues a new revision of the same match and template with another crop focus. */
export function RerenderForm({
  workspaceId,
  slug,
  matchId,
  templateId,
}: {
  workspaceId: string;
  slug: string;
  matchId: string;
  templateId: string;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(requestPosterAction, IDLE);
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const id = useId();
  return (
    <ActionForm
      action={(formData) => {
        action(formData);
        setRequestKey(crypto.randomUUID());
      }}
      className="grid gap-3 rounded-md border border-border p-4"
      data-testid="rerender-form"
    >
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="templateId" value={templateId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <FormStatus state={state} />
      <Field label="Crop focus for a new revision" name="focus" controlId={id}>
        <NativeSelect id={id} name="focus" defaultValue="top">
          <option value="center">Centre</option>
          <option value="top">Top</option>
          <option value="bottom">Bottom</option>
          <option value="left">Left</option>
          <option value="right">Right</option>
        </NativeSelect>
      </Field>
      <div>
        <SubmitButton pending={pending} pendingLabel="Queuing render…" variant="outline">
          Re-render
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ResolveFlagForm({
  workspaceId,
  slug,
  posterId,
  flag,
}: {
  workspaceId: string;
  slug: string;
  posterId: string;
  flag: string;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(resolveFlagAction, IDLE);
  const id = useId();
  return (
    <ActionForm action={action} className="grid gap-2" data-testid={`resolve-${flag}`}>
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="posterId" value={posterId} />
      <input type="hidden" name="flag" value={flag} />
      <FormStatus state={state} />
      <Field
        label="Evidence"
        name="evidence"
        controlId={id}
        hint="Why the poster is acceptable despite this flag (10–2000 characters)."
        error={fieldError(state, "evidence")}
      >
        <textarea
          id={id}
          name="evidence"
          required
          minLength={10}
          maxLength={2000}
          rows={3}
          aria-describedby={`${id}-hint${fieldError(state, "evidence") ? ` ${id}-error` : ""}`}
          className="w-full rounded-sm border border-input bg-card px-3 py-2 text-base"
        />
      </Field>
      <div>
        <SubmitButton pending={pending} pendingLabel="Resolving…" size="sm">
          Resolve flag
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
