import type { Metadata } from "next";
import Link from "next/link";

import { LogoSymbol } from "@/components/brand/logo";
import { QcBadge } from "@/components/posters/qc-badge";
import { RunStatus } from "@/components/posters/run-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ApiError } from "@/lib/http/errors";
import { listPosters, listRuns, posterListQuery } from "@/lib/posters/service";
import { atLeast } from "@/lib/workspaces/roles";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Posters" };

const FILTERS = [
  { value: "all", label: "All" },
  { value: "passed", label: "Ready" },
  { value: "review", label: "Needs review" },
  { value: "failed", label: "Blocked" },
] as const;

export default async function PostersPage(props: PageProps<"/w/[slug]/posters">) {
  const { supabase, membership } = await loadWorkspacePage((await props.params).slug);
  const search = await props.searchParams;
  const parsed = posterListQuery.safeParse({
    status: typeof search.status === "string" ? search.status : undefined,
    cursor: typeof search.cursor === "string" ? search.cursor : undefined,
  });
  const query = parsed.success ? parsed.data : posterListQuery.parse({});
  const base = `/w/${membership.slug}`;
  let page: Awaited<ReturnType<typeof listPosters>>;
  try {
    page = await listPosters(supabase, membership.id, query);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "invalid_cursor") throw error;
    page = await listPosters(supabase, membership.id, { ...query, cursor: undefined });
  }
  const runs = await listRuns(supabase, membership.id, 10);
  const href = (params: Record<string, string | undefined>) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])),
    );
    return `${base}/posters${qs.size ? `?${qs}` : ""}`;
  };

  return (
    <div className="grid gap-10">
      {search.requested === "1" ? (
        <Alert variant="success" role="status">
          <AlertDescription>Render queued. Its status updates below.</AlertDescription>
        </Alert>
      ) : null}

      <section aria-labelledby="renders-title" className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="renders-title" className="text-section">
            Renders
          </h2>
          {atLeast(membership.role, "editor") ? (
            <Link
              className="text-support font-semibold text-primary underline underline-offset-4"
              href={`${base}/studio`}
            >
              New poster in Studio
            </Link>
          ) : null}
        </div>
        <RunStatus
          workspaceId={membership.id}
          slug={membership.slug}
          initial={runs.map(({ id, state, createdAt, posterId, code }) => ({
            id,
            state,
            createdAt,
            posterId,
            code,
          }))}
        />
      </section>

      <section aria-labelledby="posters-title" className="grid gap-4">
        <h2 id="posters-title" className="text-section">
          Posters
        </h2>
        <nav aria-label="Filter posters">
          <ul className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <li key={f.value}>
                <Link
                  href={href({ status: f.value === "all" ? undefined : f.value })}
                  aria-current={query.status === f.value ? "page" : undefined}
                  className={cn(
                    "inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold",
                    query.status === f.value
                      ? "border-primary text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {page.data.length === 0 ? (
          <div
            className="flex items-start gap-4 rounded-md border border-dashed border-border p-6"
            data-testid="posters-empty"
          >
            <LogoSymbol size={32} />
            <p className="text-muted-foreground">
              {query.status === "all" ? "No posters yet." : "No posters with this status."}{" "}
              {atLeast(membership.role, "editor") ? (
                <Link className="text-primary underline underline-offset-4" href={`${base}/studio`}>
                  Generate one in Studio
                </Link>
              ) : null}
            </p>
          </div>
        ) : (
          <ul
            className="divide-y divide-border rounded-md border border-border bg-card"
            aria-label="Posters"
            data-testid="poster-list"
          >
            {page.data.map((p) => (
              <li key={p.id} className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="grid gap-1">
                  <Link
                    className="font-serif text-lg leading-6 underline-offset-4 hover:underline"
                    href={`${base}/posters/${p.id}`}
                  >
                    &ldquo;{p.quoteText.length > 140 ? `${p.quoteText.slice(0, 140)}…` : p.quoteText}&rdquo;
                  </Link>
                  <span className="text-support text-muted-foreground">
                    {p.attribution} · {new Date(p.createdAt).toLocaleString()}
                  </span>
                </div>
                <QcBadge status={p.qcStatus} />
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-4">
          {query.cursor ? (
            <Link
              className="text-support text-primary underline underline-offset-4"
              href={href({ status: query.status === "all" ? undefined : query.status })}
            >
              First page
            </Link>
          ) : null}
          {page.nextCursor ? (
            <Link
              className="text-support text-primary underline underline-offset-4"
              href={href({
                status: query.status === "all" ? undefined : query.status,
                cursor: page.nextCursor,
              })}
              data-testid="posters-next"
            >
              Older posters
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
