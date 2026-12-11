"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { startTransition, useId, type ComponentProps, type FormEvent, type ReactNode } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type ClientActionState =
  | { status: "idle" }
  | { status: "success"; message?: string; data?: unknown }
  | { status: "error"; code: string; message: string; fields?: Record<string, string> };

export const IDLE: ClientActionState = { status: "idle" };

export function fieldError(state: ClientActionState, name: string): string | undefined {
  return state.status === "error" ? state.fields?.[name] : undefined;
}

/**
 * A labelled field with hint and an error announced through aria-describedby. Renders an Input by
 * default; to wrap another control, pass it as children and give it `controlId` as its id.
 */
export function Field({
  label,
  name,
  hint,
  error,
  className,
  children,
  controlId,
  ...inputProps
}: {
  label: string;
  name: string;
  hint?: ReactNode;
  error?: string | undefined;
  children?: ReactNode;
  controlId?: string;
} & Omit<ComponentProps<"input">, "name">) {
  const generated = useId();
  const id = controlId ?? generated;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id} className="font-semibold">
        {label}
      </Label>
      {children ?? (
        <Input
          id={id}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        />
      )}
      {hint ? (
        <p id={hintId} className="text-support text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-support text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Native select styled like the inputs: accessible and works without JavaScript. */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-sm border border-input bg-card px-3 text-base transition-colors disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

/** Announces the outcome of the last submission. */
export function FormStatus({ state, className }: { state: ClientActionState; className?: string }) {
  if (state.status === "idle") return null;
  if (state.status === "success" && !state.message) return null;
  const isError = state.status === "error";
  return (
    <Alert
      variant={isError ? "destructive" : "success"}
      role={isError ? "alert" : "status"}
      className={className}
      data-testid="form-status"
    >
      {isError ? <AlertCircle aria-hidden /> : <CheckCircle2 aria-hidden />}
      <AlertDescription>{state.message}</AlertDescription>
    </Alert>
  );
}

export function SubmitButton({
  pending,
  children,
  pendingLabel,
  ...props
}: ComponentProps<typeof Button> & { pending: boolean; pendingLabel?: string }) {
  return (
    <Button type="submit" disabled={pending} aria-disabled={pending} {...props}>
      {pending ? (pendingLabel ?? "Saving…") : children}
    </Button>
  );
}

/**
 * A form bound to a useActionState action. React 19 resets uncontrolled fields after a form
 * action completes, even when it returns validation errors, so people would lose what they typed.
 * With JavaScript the submission goes through onSubmit (no reset); without it, the native action
 * still posts to the server action (progressive enhancement).
 */
export function ActionForm({
  action,
  ...props
}: { action: (formData: FormData) => void } & Omit<ComponentProps<"form">, "action" | "onSubmit">) {
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter instanceof HTMLElement ? submitter : null);
    startTransition(() => action(formData));
  }
  return <form action={action} onSubmit={onSubmit} {...props} />;
}
