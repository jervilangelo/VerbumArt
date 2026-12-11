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

import { createSourceAction, updateSourceAction } from "../../quotes/actions";

interface Scope {
  workspaceId: string;
  slug: string;
}

export interface SourceItem {
  id: string;
  name: string;
  baseUrl: string | null;
  accessMode: string;
  permissions: { automatedAccess: string; reuse: string; evidenceUrl?: string; notes?: string };
  enabled: boolean;
  version: number;
}

const PERMISSION_OPTIONS = [
  { value: "unknown", label: "Unknown" },
  { value: "granted", label: "Granted" },
  { value: "denied", label: "Denied" },
];

function SourceFields({
  state,
  source,
  idPrefix,
}: {
  state: ClientActionState;
  source?: SourceItem;
  idPrefix: string;
}) {
  return (
    <>
      <Field
        label="Name"
        name="name"
        required
        maxLength={80}
        defaultValue={source?.name}
        error={fieldError(state, "name")}
      />
      <Field
        label="Website"
        name="baseUrl"
        type="url"
        defaultValue={source?.baseUrl ?? ""}
        error={fieldError(state, "baseUrl")}
      />
      <Field
        label="Access mode"
        name="accessMode"
        controlId={`${idPrefix}-access`}
        hint="Automated modes are refused until automated access is recorded as granted."
        error={fieldError(state, "accessMode")}
      >
        <NativeSelect
          id={`${idPrefix}-access`}
          name="accessMode"
          defaultValue={source?.accessMode ?? "manual"}
        >
          <option value="manual">Manual entry only</option>
          <option value="feed">Official feed</option>
          <option value="api">Official API</option>
          <option value="permitted_automation">Automation with written permission</option>
        </NativeSelect>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Automated access" name="automatedAccess" controlId={`${idPrefix}-auto`}>
          <NativeSelect
            id={`${idPrefix}-auto`}
            name="automatedAccess"
            defaultValue={source?.permissions.automatedAccess ?? "unknown"}
          >
            {PERMISSION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Quotation reuse" name="reuse" controlId={`${idPrefix}-reuse`}>
          <NativeSelect
            id={`${idPrefix}-reuse`}
            name="reuse"
            defaultValue={source?.permissions.reuse ?? "unknown"}
          >
            {PERMISSION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field
        label="Permission evidence (URL)"
        name="evidenceUrl"
        type="url"
        defaultValue={source?.permissions.evidenceUrl ?? ""}
        hint="Terms page, written permission or feed licence."
        error={fieldError(state, "permissions.evidenceUrl")}
      />
      <Field label="Notes" name="notes" maxLength={1000} defaultValue={source?.permissions.notes ?? ""} />
    </>
  );
}

export function CreateSourceForm({ scope }: { scope: Scope }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(createSourceAction, IDLE);
  return (
    <ActionForm action={action} className="grid gap-5" noValidate data-testid="create-source-form">
      <input type="hidden" name="workspaceId" value={scope.workspaceId} />
      <input type="hidden" name="slug" value={scope.slug} />
      <FormStatus state={state} />
      <SourceFields state={state} idPrefix="new-source" />
      <div>
        <SubmitButton pending={pending}>Add source</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function EditSourceForm({ scope, source }: { scope: Scope; source: SourceItem }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(updateSourceAction, IDLE);
  return (
    <ActionForm action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="workspaceId" value={scope.workspaceId} />
      <input type="hidden" name="slug" value={scope.slug} />
      <input type="hidden" name="sourceId" value={source.id} />
      <input type="hidden" name="version" value={source.version} />
      <FormStatus state={state} />
      <SourceFields state={state} source={source} idPrefix={`source-${source.id}`} />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="enabled"
          defaultChecked={source.enabled}
          className="size-4 accent-primary"
        />
        Enabled
      </label>
      <div>
        <SubmitButton pending={pending} variant="outline">
          Save source
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
