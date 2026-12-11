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
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import { createQuoteAction, retireQuoteAction, reviseQuoteAction, verifyQuoteAction } from "./actions";

interface Scope {
  workspaceId: string;
  slug: string;
}

function ScopeFields({ scope }: { scope: Scope }) {
  return (
    <>
      <input type="hidden" name="workspaceId" value={scope.workspaceId} />
      <input type="hidden" name="slug" value={scope.slug} />
    </>
  );
}

const textareaClass =
  "w-full rounded-sm border border-input bg-card px-3 py-2 font-serif text-lg leading-7 transition-colors aria-invalid:border-destructive";

function TextArea({
  label,
  name,
  hint,
  error,
  ...props
}: {
  label: string;
  name: string;
  hint?: string;
  error?: string | undefined;
} & React.ComponentProps<"textarea">) {
  const id = `${name}-field`;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="font-semibold">
        {label}
      </Label>
      <textarea
        id={id}
        name={name}
        className={textareaClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-support text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? <p className="text-support text-destructive">{error}</p> : null}
    </div>
  );
}

export interface QuoteDefaults {
  rawText: string;
  claimedAuthor: string;
  work: string | null;
  edition: string | null;
  locator: string | null;
  sourceUrl: string | null;
  language: string;
  topics: string[];
}

function QuoteFields({ state, defaults }: { state: ClientActionState; defaults?: QuoteDefaults }) {
  return (
    <>
      <TextArea
        label="Quotation"
        name="rawText"
        rows={5}
        required
        maxLength={2000}
        defaultValue={defaults?.rawText}
        hint="Exactly as you found it. Line breaks are kept. Up to 2000 characters, never shortened."
        error={fieldError(state, "rawText")}
      />
      <Field
        label="Author as cited"
        name="claimedAuthor"
        required
        maxLength={160}
        defaultValue={defaults?.claimedAuthor}
        error={fieldError(state, "claimedAuthor")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Work" name="work" maxLength={300} defaultValue={defaults?.work ?? ""} />
        <Field
          label="Edition"
          name="edition"
          maxLength={300}
          defaultValue={defaults?.edition ?? ""}
          hint="Publisher and year, if known."
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Page or section"
          name="locator"
          maxLength={120}
          defaultValue={defaults?.locator ?? ""}
        />
        <Field label="Language" name="language" maxLength={20} defaultValue={defaults?.language ?? "en"} />
        <Field
          label="Topics"
          name="topics"
          defaultValue={defaults?.topics.join(", ") ?? ""}
          hint="Comma separated."
          error={fieldError(state, "topics")}
        />
      </div>
      <Field
        label="Where you found it (URL)"
        name="sourceUrl"
        type="url"
        defaultValue={defaults?.sourceUrl ?? ""}
        error={fieldError(state, "sourceUrl")}
      />
    </>
  );
}

type CreateResult = {
  id: string;
  duplicates: { exact: { id: string }[]; near: { id: string; similarity: number }[] };
};

export function AddQuoteForm({ scope, sources }: { scope: Scope; sources: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(createQuoteAction, IDLE);
  const created = state.status === "success" ? (state.data as CreateResult | undefined) : undefined;
  const dupes = created ? created.duplicates.exact.length + created.duplicates.near.length : 0;

  return (
    <ActionForm
      action={action}
      className="grid gap-5"
      noValidate
      data-testid="add-quote-form"
      key={created?.id}
    >
      <ScopeFields scope={scope} />
      <FormStatus state={state} />
      {created && dupes > 0 ? (
        <div
          className="rounded-md border border-sienna p-4 text-sm"
          role="status"
          data-testid="duplicate-hints"
        >
          <p className="font-semibold">Possible duplicates</p>
          <ul className="mt-2 grid gap-1">
            {created.duplicates.exact.map((d) => (
              <li key={d.id}>
                <Link
                  className="text-primary underline underline-offset-4"
                  href={`/w/${scope.slug}/quotes/${d.id}`}
                >
                  Same wording
                </Link>
              </li>
            ))}
            {created.duplicates.near.map((d) => (
              <li key={d.id}>
                <Link
                  className="text-primary underline underline-offset-4"
                  href={`/w/${scope.slug}/quotes/${d.id}`}
                >
                  Near match ({Math.round(d.similarity * 100)}% similar)
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Field label="Source" name="sourceId" controlId="quote-source" error={fieldError(state, "sourceId")}>
        <NativeSelect id="quote-source" name="sourceId" defaultValue={sources[0]?.id}>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <QuoteFields state={state} />
      <div>
        <SubmitButton pending={pending}>Add quotation</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ReviseQuoteForm({
  scope,
  quoteId,
  defaults,
}: {
  scope: Scope;
  quoteId: string;
  defaults: QuoteDefaults;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(reviseQuoteAction, IDLE);
  return (
    <ActionForm action={action} className="grid gap-5" noValidate data-testid="revise-quote-form">
      <ScopeFields scope={scope} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <FormStatus state={state} />
      <QuoteFields state={state} defaults={defaults} />
      <p className="text-support text-muted-foreground">
        Saving creates a new revision. This one keeps its history and evidence, and leaves selection.
      </p>
      <div>
        <SubmitButton pending={pending}>Save as new revision</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function RetireQuoteForm({ scope, quoteId }: { scope: Scope; quoteId: string }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(retireQuoteAction, IDLE);
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button type="button" variant="ghost" className="text-destructive" onClick={() => setOpen(true)}>
        Retire quotation
      </Button>
    );
  }
  return (
    <ActionForm action={action} className="grid gap-4" noValidate>
      <ScopeFields scope={scope} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <FormStatus state={state} />
      <Field
        label="Reason for retiring"
        name="reason"
        required
        maxLength={300}
        error={fieldError(state, "reason")}
      />
      <div className="flex gap-2">
        <SubmitButton pending={pending} variant="destructive">
          Retire
        </SubmitButton>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </ActionForm>
  );
}

function Check({ name, label, hint }: { name: string; label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name={name} className="mt-0.5 size-4 accent-primary" />
      <span>
        {label}
        {hint ? <span className="block text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

export function VerifyQuoteForm({
  scope,
  quoteId,
  rawText,
}: {
  scope: Scope;
  quoteId: string;
  rawText: string;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(verifyQuoteAction, IDLE);
  const [outcome, setOutcome] = useState("verified");
  const result =
    state.status === "success"
      ? (state.data as { status: string; comparison: { similarity: number } | null })
      : null;

  return (
    <ActionForm
      action={action}
      className="grid gap-5"
      noValidate
      data-testid="verify-form"
      key={result ? JSON.stringify(result) : "form"}
    >
      <ScopeFields scope={scope} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <FormStatus state={state} />
      {result ? (
        <p className="text-support" role="status" data-testid="verify-result">
          Recorded as <span className="font-semibold">{result.status.replace("_", " ")}</span>
          {result.comparison ? ` (similarity ${Math.round(result.comparison.similarity * 100)}%)` : ""}.
        </p>
      ) : null}
      <Field label="Outcome" name="outcome" controlId="verify-outcome">
        <NativeSelect
          id="verify-outcome"
          name="outcome"
          value={outcome}
          onChange={(e) => setOutcome(e.target.value)}
        >
          <option value="verified">Found in the edition</option>
          <option value="unverified">Could not verify</option>
          <option value="misattributed">Misattributed</option>
          <option value="disputed">Disputed</option>
        </NativeSelect>
      </Field>
      <TextArea
        label="Passage in the edition"
        name="excerpt"
        rows={5}
        maxLength={2000}
        defaultValue={outcome === "verified" ? rawText : ""}
        hint="Type the edition's exact words. The comparison decides whether it is exact, edited or a paraphrase."
        error={fieldError(state, "excerpt")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Edition checked"
          name="editionTitle"
          maxLength={300}
          error={fieldError(state, "edition")}
        />
        <Field label="Page or section" name="locator" maxLength={120} error={fieldError(state, "locator")} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Publisher" name="editionPublisher" maxLength={200} />
        <Field label="Year" name="editionYear" inputMode="numeric" maxLength={4} />
        <Field label="Translator" name="translator" maxLength={200} />
      </div>
      <div className="grid gap-2">
        <Check
          name="authorConfirmed"
          label="The author is confirmed"
          hint="Leave unticked if the name is shared or the attribution uncertain."
        />
        <Check name="translation" label="This edition is a translation" />
        <Check name="modernized" label="This edition modernizes the text" />
        <Check name="derivativeRightsCleared" label="Translation or modernization rights are cleared" />
      </div>
      <Field
        label="Evidence link (facsimile or record)"
        name="evidenceUrl"
        type="url"
        error={fieldError(state, "evidenceUrl")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reuse decision" name="reuseStatus" controlId="verify-reuse">
          <NativeSelect id="verify-reuse" name="reuseStatus" defaultValue="unknown">
            <option value="cleared">Cleared for reuse</option>
            <option value="pending">Pending</option>
            <option value="restricted">Restricted</option>
            <option value="unknown">Unknown</option>
          </NativeSelect>
        </Field>
        <Field label="Jurisdiction" name="jurisdiction" maxLength={80} hint="For example, PH or worldwide." />
      </div>
      <Field label="Reuse note" name="reuseNote" maxLength={1000} />
      <TextArea
        label="How you checked it"
        name="rationale"
        rows={3}
        required
        maxLength={2000}
        error={fieldError(state, "rationale")}
      />
      <div>
        <SubmitButton pending={pending}>Record verification</SubmitButton>
      </div>
    </ActionForm>
  );
}
