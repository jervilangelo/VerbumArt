"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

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

import { deleteWorkspaceAction, updateWorkspaceAction } from "../actions";

interface Scope {
  workspaceId: string;
  slug: string;
}

export function GeneralSettingsForm({
  scope,
  name,
  timezone,
  version,
  timeZones,
  canEdit,
}: {
  scope: Scope;
  name: string;
  timezone: string;
  version: number;
  timeZones: string[];
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(updateWorkspaceAction, IDLE);
  return (
    <ActionForm action={action} className="grid max-w-xl gap-5" noValidate>
      <input type="hidden" name="workspaceId" value={scope.workspaceId} />
      <input type="hidden" name="slug" value={scope.slug} />
      <input type="hidden" name="version" value={version} />
      <FormStatus state={state} />
      <fieldset disabled={!canEdit} className="grid gap-5 disabled:opacity-80">
        <Field
          label="Workspace name"
          name="name"
          defaultValue={name}
          required
          maxLength={80}
          error={fieldError(state, "name")}
        />
        <Field label="Time zone" name="timezone" controlId="timezone" error={fieldError(state, "timezone")}>
          <NativeSelect id="timezone" name="timezone" defaultValue={timezone} aria-label="Time zone">
            {timeZones.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replaceAll("_", " ")}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label="Address"
          name="slug-display"
          value={`/w/${scope.slug}`}
          readOnly
          hint="Addresses cannot be changed."
        />
      </fieldset>
      {canEdit ? (
        <div>
          <SubmitButton pending={pending}>Save settings</SubmitButton>
        </div>
      ) : (
        <p className="text-support text-muted-foreground">
          Only admins and owners can change these settings.
        </p>
      )}
    </ActionForm>
  );
}

export function DeleteWorkspaceForm({ scope }: { scope: Scope }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(deleteWorkspaceAction, IDLE);
  const [typed, setTyped] = useState("");
  const needsReauth = state.status === "error" && state.code === "reauthentication_required";

  return (
    <ActionForm action={action} className="grid max-w-xl gap-5" noValidate>
      <input type="hidden" name="workspaceId" value={scope.workspaceId} />
      <input type="hidden" name="slug" value={scope.slug} />
      <FormStatus state={state} />
      {needsReauth ? (
        <p>
          <Link
            className="font-semibold text-primary underline underline-offset-4"
            href={`/auth?mode=reauth&next=${encodeURIComponent(`/w/${scope.slug}/settings`)}`}
          >
            Sign in again to continue
          </Link>
        </p>
      ) : null}
      <Field
        label={`Type ${scope.slug} to confirm`}
        name="confirmSlug"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        error={fieldError(state, "confirmSlug")}
      />
      <div>
        <SubmitButton
          pending={pending}
          variant="destructive"
          disabled={pending || typed !== scope.slug}
          pendingLabel="Deleting…"
        >
          Delete workspace
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
