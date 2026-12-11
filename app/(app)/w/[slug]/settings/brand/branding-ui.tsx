"use client";

import { ImageUp } from "lucide-react";
import { useActionState, useId, useState } from "react";

import {
  ActionForm,
  Field,
  FormStatus,
  IDLE,
  NativeSelect,
  SubmitButton,
  type ClientActionState,
} from "@/components/forms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  FONT_OPTIONS,
  LOGO_CONTENT_TYPES,
  MAX_LOGO_BYTES,
  WATERMARK_LABELS,
  WATERMARK_POSITIONS,
} from "@/lib/branding/options";

import {
  activateBrandingAction,
  completeLogoUploadAction,
  createBrandingAction,
  reserveLogoUploadAction,
} from "../../actions";

interface Scope {
  workspaceId: string;
  slug: string;
}

export interface RevisionItem {
  id: string;
  revision: number;
  palette: { ink: string; paper: string; accent?: string };
  typography: { quote: string; attribution: string };
  watermark: { text?: string | null; position: string };
  logoUploadId: string | null;
  createdAt: string;
}

const fontLabel = (id: string) => FONT_OPTIONS.find((f) => f.id === id)?.label ?? id;
const fontFamily = (id: string) =>
  FONT_OPTIONS.find((f) => f.id === id)?.kind === "sans" ? "var(--va-font-sans)" : "var(--va-font-serif)";

function Swatches({ palette }: { palette: RevisionItem["palette"] }) {
  const colours = [
    ["Ink", palette.ink],
    ["Paper", palette.paper],
    ...(palette.accent ? [["Accent", palette.accent]] : []),
  ] as const;
  return (
    <ul className="flex flex-wrap gap-3" aria-label="Palette">
      {colours.map(([label, value]) => (
        <li key={label} className="flex items-center gap-2">
          <span
            aria-hidden
            className="size-5 rounded-sm border border-input"
            style={{ backgroundColor: value }}
          />
          <span className="text-support">
            {label} <span className="font-mono text-muted-foreground">{value.toUpperCase()}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function ColourField({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  const valid = /^#[0-9A-Fa-f]{6}$/.test(value);
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label} colour picker`}
          value={valid ? value : "#000000"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-10 w-12 cursor-pointer rounded-sm border border-input bg-transparent p-1"
        />
        <Input
          id={id}
          name={name}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={7}
          spellCheck={false}
          aria-invalid={!valid || undefined}
        />
      </div>
    </div>
  );
}

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function LogoUpload({ scope, onUploaded }: { scope: Scope; onUploaded: (id: string | null) => void }) {
  const [status, setStatus] = useState<{ kind: "idle" | "working" | "done" | "error"; message?: string }>({
    kind: "idle",
  });
  const [preview, setPreview] = useState<string | null>(null);
  const inputId = useId();

  async function handle(file: File | undefined) {
    onUploaded(null);
    setPreview(null);
    if (!file) return setStatus({ kind: "idle" });
    if (!(LOGO_CONTENT_TYPES as readonly string[]).includes(file.type)) {
      return setStatus({ kind: "error", message: "Choose a PNG, JPEG or WebP image. SVG is not accepted." });
    }
    if (file.size > MAX_LOGO_BYTES)
      return setStatus({ kind: "error", message: "Logos must be at most 2 MB." });

    setStatus({ kind: "working", message: "Uploading…" });
    try {
      const reserved = await reserveLogoUploadAction({
        ...scope,
        contentType: file.type,
        size: file.size,
        sha256: await sha256(file),
      });
      if (reserved.status !== "success" || !reserved.data) {
        return setStatus({
          kind: "error",
          message: reserved.status === "error" ? reserved.message : "Upload failed.",
        });
      }
      const put = await fetch(reserved.data.signedUploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type, "x-upsert": "false" },
        body: file,
      });
      if (!put.ok) return setStatus({ kind: "error", message: "The upload did not finish. Try again." });

      const completed = await completeLogoUploadAction({ ...scope, uploadId: reserved.data.uploadId });
      if (completed.status !== "success") {
        return setStatus({
          kind: "error",
          message: completed.status === "error" ? completed.message : "Upload failed.",
        });
      }
      setPreview(URL.createObjectURL(file));
      onUploaded(reserved.data.uploadId);
      setStatus({ kind: "done", message: "Logo verified and ready to use in this revision." });
    } catch {
      setStatus({
        kind: "error",
        message: "The upload did not finish. Check your connection and try again.",
      });
    }
  }

  return (
    <div className="grid gap-2">
      <label htmlFor={inputId} className="text-sm font-semibold">
        Logo (optional)
      </label>
      <div className="flex items-center gap-3">
        <label
          htmlFor={inputId}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm border border-input px-3 text-sm font-semibold transition-colors hover:bg-muted"
        >
          <ImageUp aria-hidden className="size-4" strokeWidth={1.5} />
          Choose image
        </label>
        <input
          id={inputId}
          type="file"
          accept={LOGO_CONTENT_TYPES.join(",")}
          className="sr-only"
          onChange={(e) => void handle(e.target.files?.[0])}
          data-testid="logo-input"
        />
        {preview ? (
          // A local blob: URL for the chosen file; next/image cannot optimize it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Selected logo" className="h-10 w-auto rounded-sm border border-border" />
        ) : null}
      </div>
      <p
        className={
          status.kind === "error" ? "text-support text-destructive" : "text-support text-muted-foreground"
        }
        role={status.kind === "error" ? "alert" : "status"}
        data-testid="logo-status"
      >
        {status.message ?? "PNG, JPEG or WebP, up to 2 MB. Checked before it can be used."}
      </p>
    </div>
  );
}

export function BrandingForm({ scope, base }: { scope: Scope; base: RevisionItem | null }) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(createBrandingAction, IDLE);
  const [ink, setInk] = useState(base?.palette.ink ?? "#201D18");
  const [paper, setPaper] = useState(base?.palette.paper ?? "#F3ECDD");
  const [accent, setAccent] = useState(base?.palette.accent ?? "");
  const [quoteFont, setQuoteFont] = useState(base?.typography.quote ?? "source-serif-4");
  const [attributionFont, setAttributionFont] = useState(base?.typography.attribution ?? "source-sans-3");
  const [watermarkText, setWatermarkText] = useState(base?.watermark.text ?? "");
  const [position, setPosition] = useState(base?.watermark.position ?? "none");
  const [logoUploadId, setLogoUploadId] = useState<string | null>(base?.logoUploadId ?? null);

  return (
    <ActionForm action={action} className="grid gap-6" noValidate data-testid="branding-form">
      <input type="hidden" name="workspaceId" value={scope.workspaceId} />
      <input type="hidden" name="slug" value={scope.slug} />
      <input type="hidden" name="logoUploadId" value={logoUploadId ?? ""} />
      <FormStatus state={state} />
      {state.status === "error" && state.fields ? (
        <Alert variant="destructive">
          <AlertDescription>
            {Object.entries(state.fields)
              .map(([field, message]) => `${field}: ${message}`)
              .join(" ")}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <ColourField label="Ink" name="ink" value={ink} onChange={setInk} />
        <ColourField label="Paper" name="paper" value={paper} onChange={setPaper} />
        <ColourField label="Accent (optional)" name="accent" value={accent} onChange={setAccent} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Quotation font" name="quoteFont" controlId="quote-font">
          <NativeSelect
            id="quote-font"
            name="quoteFont"
            value={quoteFont}
            onChange={(e) => setQuoteFont(e.target.value)}
            aria-label="Quotation font"
          >
            {FONT_OPTIONS.map((font) => (
              <option key={font.id} value={font.id}>
                {font.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Attribution font" name="attributionFont" controlId="attribution-font">
          <NativeSelect
            id="attribution-font"
            name="attributionFont"
            value={attributionFont}
            onChange={(e) => setAttributionFont(e.target.value)}
            aria-label="Attribution font"
          >
            {FONT_OPTIONS.map((font) => (
              <option key={font.id} value={font.id}>
                {font.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Watermark text (optional)"
          name="watermarkText"
          value={watermarkText}
          onChange={(e) => setWatermarkText(e.target.value)}
          maxLength={80}
        />
        <Field label="Watermark position" name="watermarkPosition" controlId="watermark-position">
          <NativeSelect
            id="watermark-position"
            name="watermarkPosition"
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            aria-label="Watermark position"
          >
            {WATERMARK_POSITIONS.map((value) => (
              <option key={value} value={value}>
                {WATERMARK_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <LogoUpload scope={scope} onUploaded={(id) => setLogoUploadId(id ?? base?.logoUploadId ?? null)} />

      <figure className="grid gap-2">
        <div
          className="relative grid aspect-square max-w-xs place-content-center rounded-sm border p-8 text-center"
          style={{ backgroundColor: paper, color: ink, borderColor: accent || ink }}
          data-testid="branding-preview"
        >
          <p style={{ fontFamily: fontFamily(quoteFont) }} className="text-xl leading-7 italic">
            “A thing of beauty is a joy for ever:”
          </p>
          <p
            style={{ fontFamily: fontFamily(attributionFont) }}
            className="mt-3 text-xs tracking-wide uppercase"
          >
            John Keats
          </p>
          {position !== "none" && watermarkText ? (
            <span
              className="absolute text-[10px] opacity-80"
              style={{
                [position.startsWith("top") ? "top" : "bottom"]: 8,
                [position.endsWith("left") ? "left" : "right"]: 10,
                fontFamily: fontFamily(attributionFont),
              }}
            >
              {watermarkText}
            </span>
          ) : null}
        </div>
        <figcaption className="text-support text-muted-foreground">
          Approximate preview using platform fonts. Posters render with the chosen fonts (
          {fontLabel(quoteFont)}, {fontLabel(attributionFont)}) in a later release.
        </figcaption>
      </figure>

      <div>
        <SubmitButton pending={pending}>Save as new revision</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function RevisionRow({
  scope,
  revision,
  active,
  canActivate,
  policyVersion,
}: {
  scope: Scope;
  revision: RevisionItem;
  active: boolean;
  canActivate: boolean;
  policyVersion: number;
}) {
  const [state, action, pending] = useActionState<ClientActionState, FormData>(activateBrandingAction, IDLE);
  return (
    <li className="grid gap-3 py-4" data-testid="revision-row" data-revision={revision.revision}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">
          Revision {revision.revision}
          <span className="ml-2 text-support font-normal text-muted-foreground">
            {new Date(revision.createdAt).toLocaleString()}
          </span>
        </p>
        {active ? (
          <Badge variant="verified">Active</Badge>
        ) : canActivate ? (
          <ActionForm action={action}>
            <input type="hidden" name="workspaceId" value={scope.workspaceId} />
            <input type="hidden" name="slug" value={scope.slug} />
            <input type="hidden" name="brandingId" value={revision.id} />
            <input type="hidden" name="policyVersion" value={policyVersion} />
            <SubmitButton pending={pending} size="sm" variant="outline" pendingLabel="Activating…">
              Make active
            </SubmitButton>
          </ActionForm>
        ) : null}
      </div>
      <Swatches palette={revision.palette} />
      <p className="text-support text-muted-foreground">
        {fontLabel(revision.typography.quote)} / {fontLabel(revision.typography.attribution)} ·{" "}
        {revision.watermark.position === "none" || !revision.watermark.text
          ? "no watermark"
          : `watermark “${revision.watermark.text}” ${WATERMARK_LABELS[revision.watermark.position as keyof typeof WATERMARK_LABELS]?.toLowerCase() ?? ""}`}
        {revision.logoUploadId ? " · logo" : ""}
      </p>
      <FormStatus state={state} />
    </li>
  );
}
