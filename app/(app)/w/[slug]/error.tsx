"use client";

import { AlertCircle } from "lucide-react";
import { useEffect, useRef } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Inline error with retry and a reference for support (§8). */
export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <Alert variant="destructive" data-testid="workspace-error">
      <AlertCircle aria-hidden />
      <AlertTitle ref={heading} tabIndex={-1}>
        This page could not load.
      </AlertTitle>
      <AlertDescription className="grid gap-3">
        <p>
          Try again. If it keeps failing, quote reference <code>{error.digest ?? "unavailable"}</code>.
        </p>
        <div>
          <Button size="sm" variant="outline" onClick={reset}>
            Try again
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}
