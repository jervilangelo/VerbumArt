"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section role="alert" className="mx-auto flex max-w-xl flex-col items-start px-6 py-24">
      <p className="text-eyebrow text-destructive">Something went wrong</p>
      <h1 className="mt-3 text-page-title">This page could not be shown.</h1>
      <p className="mt-4 text-muted-foreground">
        Try again. If the problem continues, report it with the reference below.
      </p>
      {error.digest ? (
        <p className="mt-4 text-support text-muted-foreground">
          Reference: <code className="font-mono">{error.digest}</code>
        </p>
      ) : null}
      <Button className="mt-8" onClick={reset}>
        Try again
      </Button>
    </section>
  );
}
