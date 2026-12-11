"use client";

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

import { createWorkspaceAction } from "./actions";

function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function CreateWorkspaceForm({
  timeZones,
  defaultZone,
}: {
  timeZones: string[];
  defaultZone: string;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(createWorkspaceAction, IDLE);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  return (
    <ActionForm action={action} className="grid gap-5" noValidate data-testid="create-workspace-form">
      <FormStatus state={state} />
      <Field
        label="Workspace name"
        name="name"
        required
        maxLength={80}
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          if (!slugTouched) setSlug(slugify(event.target.value));
        }}
        hint="Usually the name of the page or publication, such as The Bruised Pilgrim."
        error={fieldError(state, "name")}
      />
      <Field
        label="Address"
        name="slug"
        required
        maxLength={48}
        value={slug}
        onChange={(event) => {
          setSlugTouched(true);
          setSlug(event.target.value.toLowerCase());
        }}
        hint={`Appears in links: /w/${slug || "your-address"}. Lowercase letters, digits and hyphens.`}
        error={fieldError(state, "slug")}
        spellCheck={false}
        autoCapitalize="off"
      />
      <Field
        label="Time zone"
        name="timezone"
        controlId="timezone"
        hint="Schedules and daily slots use this zone."
        error={fieldError(state, "timezone")}
      >
        <NativeSelect id="timezone" name="timezone" defaultValue={defaultZone} aria-label="Time zone">
          {timeZones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll("_", " ")}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div>
        <SubmitButton pending={pending} pendingLabel="Creating…">
          Create workspace
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
