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
import { cn } from "@/lib/utils";

import { requestPosterAction } from "../posters/actions";

export interface StudioQuoteOption {
  quoteId: string;
  text: string;
  author: string;
  matches: { matchId: string; title: string; credit: string; thumbnailUrl: string | null; score: number }[];
}

const FOCUS_LABELS = {
  center: "Centre",
  top: "Top",
  bottom: "Bottom",
  left: "Left",
  right: "Right",
} as const;

/** Step form (§8 Studio): verified quotation → passing artwork match → template and crop → generate. */
export function StudioForm({
  workspaceId,
  slug,
  quotes,
  templates,
}: {
  workspaceId: string;
  slug: string;
  quotes: StudioQuoteOption[];
  templates: { id: string; slug: string; revision: number }[];
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(requestPosterAction, IDLE);
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [quoteId, setQuoteId] = useState(quotes[0]?.quoteId ?? "");
  const [matchId, setMatchId] = useState(quotes[0]?.matches[0]?.matchId ?? "");
  const quote = quotes.find((q) => q.quoteId === quoteId);
  const ids = { quote: useId(), match: useId(), template: useId(), focus: useId() };

  return (
    <ActionForm
      action={(formData) => {
        action(formData);
        setRequestKey(crypto.randomUUID());
      }}
      className="grid gap-8"
      data-testid="studio-form"
    >
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <FormStatus state={state} />

      <fieldset className="grid gap-3" aria-describedby={`${ids.quote}-hint`}>
        <legend className="text-eyebrow text-muted-foreground">Step 1 · Quotation</legend>
        <p id={`${ids.quote}-hint`} className="text-support text-muted-foreground">
          Only verified quotations with rights-cleared artwork are listed.
        </p>
        <div className="grid gap-2">
          {quotes.map((q) => (
            <label
              key={q.quoteId}
              className={cn(
                "flex cursor-pointer gap-3 rounded-md border bg-card p-4 has-focus-visible:ring-2 has-focus-visible:ring-ring",
                q.quoteId === quoteId ? "border-primary" : "border-border",
              )}
            >
              <input
                type="radio"
                name="quoteId"
                value={q.quoteId}
                checked={q.quoteId === quoteId}
                onChange={() => {
                  setQuoteId(q.quoteId);
                  setMatchId(q.matches[0]?.matchId ?? "");
                }}
                className="mt-1.5 accent-primary"
              />
              <span className="grid gap-1">
                <span className="font-serif text-lg leading-6">&ldquo;{q.text}&rdquo;</span>
                <span className="text-support text-muted-foreground">{q.author}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="text-eyebrow text-muted-foreground">Step 2 · Artwork</legend>
        {fieldError(state, "matchId") ? (
          <p className="text-support text-destructive">{fieldError(state, "matchId")}</p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(quote?.matches ?? []).map((m) => (
            <label
              key={m.matchId}
              className={cn(
                "grid cursor-pointer content-start gap-2 rounded-md border bg-card p-3 has-focus-visible:ring-2 has-focus-visible:ring-ring",
                m.matchId === matchId ? "border-primary" : "border-border",
              )}
              data-testid="studio-match"
            >
              {m.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={m.thumbnailUrl}
                  alt=""
                  className="h-40 w-full border border-border object-contain"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="grid h-40 place-items-center border border-dashed border-border text-support text-muted-foreground">
                  No thumbnail
                </span>
              )}
              <span className="flex items-start gap-2">
                <input
                  type="radio"
                  name="matchId"
                  value={m.matchId}
                  checked={m.matchId === matchId}
                  onChange={() => setMatchId(m.matchId)}
                  className="mt-1 accent-primary"
                />
                <span className="grid gap-0.5">
                  <span className="font-semibold">{m.title}</span>
                  <span className="text-support text-muted-foreground">{m.credit}</span>
                  <span className="text-support text-muted-foreground">
                    Match {Math.round(m.score * 100)}%
                  </span>
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-eyebrow text-muted-foreground">Step 3 · Layout</legend>
        <Field
          label="Template"
          name="templateId"
          controlId={ids.template}
          error={fieldError(state, "templateId")}
        >
          <NativeSelect id={ids.template} name="templateId" defaultValue={templates[0]?.id}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.slug} (revision {t.revision})
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label="Crop focus"
          name="focus"
          controlId={ids.focus}
          hint="Which part of the artwork to keep when cropping square."
        >
          <NativeSelect
            id={ids.focus}
            name="focus"
            defaultValue="center"
            aria-describedby={`${ids.focus}-hint`}
          >
            {Object.entries(FOCUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </fieldset>

      <div>
        <SubmitButton
          pending={pending}
          pendingLabel="Queuing render…"
          disabled={pending || !matchId || templates.length === 0}
        >
          Generate poster
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
