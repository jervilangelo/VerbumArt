import type { Metadata } from "next";
import Link from "next/link";

import { LogoSymbol } from "@/components/brand/logo";
import { EligibilityBadge, VerificationBadge } from "@/components/quotes/status";
import { Button } from "@/components/ui/button";
import { QUOTE_FILTERS, quoteListQuery, type QuoteFilter } from "@/lib/quotes/schemas";
import { listQuotes, listSources } from "@/lib/quotes/service";
import { cn } from "@/lib/utils";
import { atLeast } from "@/lib/workspaces/roles";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

import { AddQuoteForm } from "./quote-forms";

export const metadata: Metadata = { title: "Quotations" };

const FILTER_LABELS: Record<QuoteFilter, string> = {
  current: "All current",
  eligible: "Eligible",
  review: "Needs review",
  retired: "Retired",
};

export default async function QuotesPage(props: PageProps<"/w/[slug]/quotes">) {
  const { slug } = await props.params;
  const params = await props.searchParams;
  const { supabase, membership } = await loadWorkspacePage(slug);
  const parsed = quoteListQuery.safeParse({ filter: params.filter, cursor: params.cursor });
  const query = parsed.success ? parsed.data : quoteListQuery.parse({});
  const [{ data: quotes, nextCursor }, sources] = await Promise.all([
    listQuotes(supabase, membership.id, query),
    listSources(supabase, membership.id),
  ]);
  const base = `/w/${membership.slug}/quotes`;
  const canEdit = atLeast(membership.role, "editor");
  const enabledSources = sources.filter((s) => s.enabled).map((s) => ({ id: s.id, name: s.name }));

  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-6">
      <section className="lg:col-span-7" aria-labelledby="quotes-title">
        <h2 id="quotes-title" className="text-section">
          Quotations
        </h2>
        <p className="mt-1 max-w-[62ch] text-muted-foreground">
          Only quotations verified word for word against a named edition, with reuse cleared, are eligible for
          posters.
        </p>

        <nav aria-label="Filter quotations" className="mt-6 flex flex-wrap gap-2">
          {QUOTE_FILTERS.map((filter) => (
            <Link
              key={filter}
              href={`${base}?filter=${filter}`}
              aria-current={query.filter === filter ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-sm font-semibold transition-colors",
                query.filter === filter
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input hover:bg-muted",
              )}
            >
              {FILTER_LABELS[filter]}
            </Link>
          ))}
        </nav>

        {quotes.length === 0 ? (
          <div
            className="mt-6 flex items-start gap-4 rounded-md border border-dashed border-border p-6"
            data-testid="quotes-empty"
          >
            <LogoSymbol size={32} />
            <div>
              <h3 className="font-semibold">Nothing here yet</h3>
              <p className="mt-1 text-muted-foreground">
                {query.filter === "current"
                  ? "Add a quotation with its citation, then verify it against an edition."
                  : "No quotations match this filter."}
              </p>
            </div>
          </div>
        ) : (
          <ul className="mt-6 divide-y divide-border" aria-label="Quotations" data-testid="quote-list">
            {quotes.map((quote) => (
              <li key={quote.id} className="py-5">
                <Link href={`${base}/${quote.id}`} className="group block">
                  <blockquote className="line-clamp-3 text-quote whitespace-pre-line group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                    “{quote.rawText}”
                  </blockquote>
                  <p className="mt-2 text-support text-muted-foreground">
                    — {quote.claimedAuthor}
                    {quote.work ? (
                      <>
                        , <cite>{quote.work}</cite>
                      </>
                    ) : null}
                    {quote.locator ? `, ${quote.locator}` : ""}
                  </p>
                </Link>
                <div className="mt-3 flex flex-wrap gap-2">
                  <VerificationBadge status={quote.verificationStatus} />
                  <EligibilityBadge eligible={quote.eligible} reasons={quote.blockReasons} />
                  {quote.topics.map((topic) => (
                    <span key={topic} className="text-support text-muted-foreground">
                      #{topic}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}

        {query.cursor || nextCursor ? (
          <nav aria-label="Pages" className="mt-6 flex gap-3">
            {query.cursor ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`${base}?filter=${query.filter}`}>First page</Link>
              </Button>
            ) : null}
            {nextCursor ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`${base}?filter=${query.filter}&cursor=${encodeURIComponent(nextCursor)}`}>
                  Next page
                </Link>
              </Button>
            ) : null}
          </nav>
        ) : null}
      </section>

      <section className="lg:col-span-4 lg:col-start-9" aria-labelledby="add-title">
        {canEdit ? (
          <div className="rounded-md border border-border bg-card p-6">
            <h2 id="add-title" className="text-section">
              Add a quotation
            </h2>
            <p className="mt-1 mb-6 text-support text-muted-foreground">
              Cite where you found it. Verification against an edition comes next.
            </p>
            {enabledSources.length > 0 ? (
              <AddQuoteForm
                scope={{ workspaceId: membership.id, slug: membership.slug }}
                sources={enabledSources}
              />
            ) : (
              <p className="text-support">No enabled sources. An admin can enable one under Sources.</p>
            )}
          </div>
        ) : (
          <p id="add-title" className="text-support text-muted-foreground">
            Editors, admins and owners can add and verify quotations.
          </p>
        )}
      </section>
    </div>
  );
}
