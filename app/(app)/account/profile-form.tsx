"use client";

import { useActionState } from "react";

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

import { updateProfileAction } from "./actions";

const LOCALES = [
  { value: "en", label: "English" },
  { value: "en-PH", label: "English (Philippines)" },
  { value: "en-US", label: "English (United States)" },
  { value: "en-GB", label: "English (United Kingdom)" },
  { value: "fil", label: "Filipino" },
];

export function ProfileForm({
  displayName,
  locale,
  version,
}: {
  displayName: string;
  locale: string;
  version: number;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(updateProfileAction, IDLE);
  const options = LOCALES.some((l) => l.value === locale)
    ? LOCALES
    : [{ value: locale, label: locale }, ...LOCALES];
  return (
    <ActionForm action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="version" value={version} />
      <FormStatus state={state} />
      <Field
        label="Display name"
        name="displayName"
        defaultValue={displayName}
        required
        maxLength={80}
        hint="Shown to people in your workspaces."
        error={fieldError(state, "displayName")}
      />
      <Field label="Language" name="locale" controlId="locale" error={fieldError(state, "locale")}>
        <NativeSelect id="locale" name="locale" defaultValue={locale} aria-label="Language">
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div>
        <SubmitButton pending={pending}>Save profile</SubmitButton>
      </div>
    </ActionForm>
  );
}
