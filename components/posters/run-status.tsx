"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";

export interface RunItem {
  id: string;
  state: string;
  createdAt: string;
  posterId: string | null;
  code: string | null;
}

const LABEL: Record<
  string,
  { text: string; variant: "info" | "verified" | "action" | "destructive" | "outline" }
> = {
  queued: { text: "Queued", variant: "outline" },
  running: { text: "Rendering", variant: "info" },
  succeeded: { text: "Ready", variant: "verified" },
  review: { text: "Needs review", variant: "action" },
  failed: { text: "Blocked", variant: "destructive" },
  cancelled: { text: "Cancelled", variant: "outline" },
};

const PENDING = new Set(["queued", "running"]);

/**
 * Pending render runs (§8: poll pending jobs with backoff, pause in hidden tabs). Status changes are
 * announced politely; when a run finishes the page data refreshes.
 */
export function RunStatus({
  workspaceId,
  slug,
  initial,
}: {
  workspaceId: string;
  slug: string;
  initial: RunItem[];
}) {
  const router = useRouter();
  const [runs, setRuns] = useState(initial);
  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);
  const delay = useRef(2000);

  useEffect(() => {
    if (!runs.some((r) => PENDING.has(r.state))) return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    const poll = async () => {
      if (document.hidden) {
        timer = setTimeout(poll, delay.current);
        return;
      }
      try {
        const response = await fetch(`/api/v1/workspaces/${workspaceId}/jobs`, { cache: "no-store" });
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            error?: { message?: string; requestId?: string };
          } | null;
          throw new Error(
            `${body?.error?.message ?? "Status unavailable."} Reference ${body?.error?.requestId ?? "unknown"}.`,
          );
        }
        const { data } = (await response.json()) as { data: RunItem[] };
        if (cancelled) return;
        setError(null);
        const finished = data.filter(
          (r) => !PENDING.has(r.state) && runs.find((p) => p.id === r.id && PENDING.has(p.state)),
        );
        if (finished.length > 0) {
          setAnnouncement(
            finished.map((r) => `Poster ${LABEL[r.state]?.text.toLowerCase() ?? r.state}.`).join(" "),
          );
          router.refresh();
        }
        setRuns(data);
        delay.current = Math.min(delay.current * 1.5, 15_000);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Status unavailable.");
        delay.current = Math.min(delay.current * 2, 30_000);
      }
      if (!cancelled) timer = setTimeout(poll, delay.current);
    };
    timer = setTimeout(poll, delay.current);
    const onVisible = () => {
      if (!document.hidden) {
        delay.current = 2000;
        clearTimeout(timer);
        timer = setTimeout(poll, 0);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [runs, workspaceId, router]);

  const recent = runs.slice(0, 5);
  return (
    <div className="grid gap-3" data-testid="run-status">
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {error ? (
        <p className="text-support text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {recent.length === 0 ? (
        <p className="text-support text-muted-foreground">No renders yet.</p>
      ) : (
        <ul className="divide-y divide-border" aria-label="Recent renders">
          {recent.map((run) => {
            const label = LABEL[run.state] ?? { text: run.state, variant: "outline" as const };
            return (
              <li
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
                data-testid="run-row"
                data-state={run.state}
              >
                <span className="text-support text-muted-foreground">
                  {new Date(run.createdAt).toLocaleString()}
                </span>
                <span className="flex items-center gap-2">
                  <Badge variant={label.variant}>{label.text}</Badge>
                  {run.posterId ? (
                    <Link
                      className="text-support text-primary underline underline-offset-4"
                      href={`/w/${slug}/posters/${run.posterId}`}
                    >
                      Open poster
                    </Link>
                  ) : run.code ? (
                    <span className="text-support text-muted-foreground">{run.code}</span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
