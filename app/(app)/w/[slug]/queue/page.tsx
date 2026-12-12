import type { Metadata } from "next";
import Link from "next/link";

import { LogoSymbol } from "@/components/brand/logo";
import { PublishingStatus } from "@/components/posters/publishing-status";
import { QcBadge } from "@/components/posters/qc-badge";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/http/errors";
import { queueDrafts, workspacePublishing } from "@/lib/posters/dashboard";
import { hasPublishCapability } from "@/lib/workspaces/roles";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

export const metadata: Metadata = { title: "Publishing queue" };

export default async function QueuePage(props: PageProps<"/w/[slug]/queue">) {
  const { supabase, membership } = await loadWorkspacePage((await props.params).slug);
  const search = await props.searchParams;
  const cursor = typeof search.cursor === "string" && search.cursor.length <= 200 ? search.cursor : undefined;
  const base = `/w/${membership.slug}`;
  const publisher = hasPublishCapability(membership.role, membership.canPublish);
  const publishing = await workspacePublishing(supabase, membership.id);
  let page: Awaited<ReturnType<typeof queueDrafts>>;
  try {
    page = await queueDrafts(supabase, membership.id, cursor);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "invalid_cursor") throw error;
    page = await queueDrafts(supabase, membership.id);
  }

  return (
    <section aria-labelledby="queue-title" className="grid gap-6">
      <div className="grid gap-2">
        <h2 id="queue-title" className="text-section">
          Publishing queue
        </h2>
        <p className="max-w-[62ch] text-muted-foreground">
          Quality-passed poster revisions waiting for a publisher. Each draft is reviewed at its exact
          revision.
        </p>
        <PublishingStatus publishing={publishing} />
      </div>
      {page.data.length === 0 ? (
        <div
          className="flex items-start gap-4 rounded-md border border-dashed border-border p-6"
          data-testid="queue-empty"
        >
          <LogoSymbol size={32} />
          <p className="text-muted-foreground">
            Queue clear. Posters that pass every quality gate appear here.{" "}
            <Link className="text-primary underline underline-offset-4" href={`${base}/posters`}>
              See all posters
            </Link>
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" aria-label="Drafts" data-testid="queue-list">
          {page.data.map((p) => (
            <li
              key={p.id}
              className="grid gap-3 rounded-md border border-border bg-card p-4"
              data-testid="queue-draft"
            >
              <div className="flex items-center justify-between gap-3">
                <QcBadge status={p.qcStatus} />
                <span className="text-support text-muted-foreground">Revision {p.sha256.slice(0, 8)}</span>
              </div>
              <p className="font-serif text-lg leading-6">&ldquo;{p.quoteText}&rdquo;</p>
              <p className="text-support text-muted-foreground">{p.attribution}</p>
              <div className="flex flex-wrap items-center gap-3">
                <Button asChild variant="outline" size="sm">
                  <Link href={`${base}/posters/${p.id}`}>Review revision</Link>
                </Button>
                {publisher ? (
                  <Button size="sm" disabled aria-describedby={`approve-note-${p.id}`}>
                    Approve
                  </Button>
                ) : null}
              </div>
              {publisher ? (
                <p id={`approve-note-${p.id}`} className="text-support text-muted-foreground">
                  Approval opens when a Facebook Page is connected (Phase 8).
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {page.nextCursor ? (
        <Link
          className="text-support text-primary underline underline-offset-4"
          href={`${base}/queue?cursor=${page.nextCursor}`}
        >
          More drafts
        </Link>
      ) : null}
    </section>
  );
}
