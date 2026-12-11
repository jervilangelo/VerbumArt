import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { MatchPanel } from "@/components/artwork/match-panel";
import { EligibilityBadge, ReasonList, VerificationBadge } from "@/components/quotes/status";
import { Badge } from "@/components/ui/badge";
import { latestMatches } from "@/lib/artwork/service";
import { ApiError } from "@/lib/http/errors";
import { getQuote, type QuoteDetail } from "@/lib/quotes/service";
import { atLeast } from "@/lib/workspaces/roles";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

import { FindArtworkForm } from "../../artwork/find-artwork";
import { RetireQuoteForm, ReviseQuoteForm, VerifyQuoteForm } from "../quote-forms";

export const metadata: Metadata = { title: "Quotation" };

const REUSE_LABEL: Record<string, string> = {
  cleared: "Reuse cleared",
  pending: "Reuse pending",
  restricted: "Reuse restricted",
  unknown: "Reuse unknown",
};

function editionText(citation: Record<string, unknown>): string | null {
  const edition = citation.edition as
    { title?: string; publisher?: string; year?: number; translator?: string } | undefined;
  if (!edition?.title) return null;
  return [
    edition.title,
    edition.translator ? `tr. ${edition.translator}` : null,
    edition.publisher,
    edition.year,
  ]
    .filter(Boolean)
    .join(", ");
}

async function load(
  supabase: Parameters<typeof getQuote>[0],
  workspaceId: string,
  quoteId: string,
): Promise<QuoteDetail> {
  if (!/^[0-9a-f-]{36}$/.test(quoteId)) notFound();
  try {
    return await getQuote(supabase, workspaceId, quoteId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

export default async function QuoteDetailPage(props: PageProps<"/w/[slug]/quotes/[quoteId]">) {
  const { slug, quoteId } = await props.params;
  const { supabase, membership } = await loadWorkspacePage(slug);
  const quote = await load(supabase, membership.id, quoteId);
  const scope = { workspaceId: membership.id, slug: membership.slug };
  const base = `/w/${membership.slug}/quotes`;
  const current = !quote.retired;
  const canEdit = atLeast(membership.role, "editor") && current;
  const currentVerificationId = quote.verifications[0]?.id ?? null;
  const matches = currentVerificationId
    ? await latestMatches(supabase, membership.id, currentVerificationId)
    : null;

  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-6">
      <article className="lg:col-span-7" aria-labelledby="quote-text">
        <p className="text-support">
          <Link
            href={base}
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            ← All quotations
          </Link>
        </p>
        {quote.supersededById ? (
          <p className="mt-4 rounded-md border border-slate p-3 text-support" role="status">
            This is an earlier revision.{" "}
            <Link
              className="font-semibold text-primary underline underline-offset-4"
              href={`${base}/${quote.supersededById}`}
            >
              Open the current revision
            </Link>
          </p>
        ) : null}
        <blockquote id="quote-text" className="mt-6 font-serif text-2xl leading-9 whitespace-pre-line italic">
          “{quote.rawText}”
        </blockquote>
        <p className="mt-4 text-muted-foreground">
          — {quote.claimedAuthor}
          {quote.work ? (
            <>
              , <cite>{quote.work}</cite>
            </>
          ) : null}
          {quote.edition ? `, ${quote.edition}` : ""}
          {quote.locator ? `, ${quote.locator}` : ""}
        </p>
        <div className="mt-4 flex flex-wrap gap-2" data-testid="quote-status">
          <VerificationBadge status={quote.verificationStatus} />
          <EligibilityBadge eligible={quote.eligible} reasons={quote.blockReasons} />
          {quote.reuseStatus ? (
            <Badge variant="outline">{REUSE_LABEL[quote.reuseStatus] ?? quote.reuseStatus}</Badge>
          ) : null}
        </div>
        <div className="mt-4" data-testid="block-reasons">
          <ReasonList reasons={quote.blockReasons} />
        </div>

        <section className="mt-10 border-t border-border pt-6" aria-labelledby="provenance-title">
          <h2 id="provenance-title" className="text-section">
            Provenance
          </h2>
          <dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-support">
            <dt className="text-muted-foreground">Source</dt>
            <dd>{quote.sourceName}</dd>
            <dt className="text-muted-foreground">Found at</dt>
            <dd className="break-all">
              {quote.sourceUrl ? (
                <a
                  className="text-primary underline underline-offset-4"
                  href={quote.sourceUrl}
                  rel="noreferrer nofollow"
                >
                  {quote.sourceUrl}
                </a>
              ) : (
                "Not recorded"
              )}
            </dd>
            <dt className="text-muted-foreground">Retrieved</dt>
            <dd>{new Date(quote.retrievedAt).toLocaleString()}</dd>
            <dt className="text-muted-foreground">Author record</dt>
            <dd>{quote.authorName ?? "Unmatched"}</dd>
            <dt className="text-muted-foreground">Language</dt>
            <dd>{quote.language}</dd>
            {quote.supersedesId ? (
              <>
                <dt className="text-muted-foreground">Revises</dt>
                <dd>
                  <Link
                    className="text-primary underline underline-offset-4"
                    href={`${base}/${quote.supersedesId}`}
                  >
                    Previous revision
                  </Link>
                </dd>
              </>
            ) : null}
            {quote.retired && quote.retiredReason !== "superseded" ? (
              <>
                <dt className="text-muted-foreground">Retired</dt>
                <dd>{quote.retiredReason}</dd>
              </>
            ) : null}
          </dl>
        </section>

        <section className="mt-10 border-t border-border pt-6" aria-labelledby="history-title">
          <h2 id="history-title" className="text-section">
            Verification history
          </h2>
          {quote.verifications.length === 0 ? (
            <p className="mt-2 text-muted-foreground">Not verified yet.</p>
          ) : (
            <ol className="mt-2 divide-y divide-border" data-testid="verification-history">
              {quote.verifications.map((v) => {
                const comparison = v.evidence.comparison as { similarity?: number } | undefined;
                return (
                  <li key={v.id} className="grid gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <VerificationBadge status={v.status} />
                      <Badge variant="outline">{REUSE_LABEL[v.reuseStatus] ?? v.reuseStatus}</Badge>
                      <span className="text-support text-muted-foreground">
                        {new Date(v.checkedAt).toLocaleString()}
                        {v.reviewerName ? ` · ${v.reviewerName}` : ""}
                      </span>
                    </div>
                    {editionText(v.citation) ? (
                      <p className="text-support">
                        {editionText(v.citation)}
                        {typeof v.citation.locator === "string" ? `, ${v.citation.locator}` : ""}
                      </p>
                    ) : null}
                    {v.displayText ? (
                      <blockquote className="border-l-2 border-border pl-3 text-quote whitespace-pre-line">
                        {v.displayText}
                      </blockquote>
                    ) : null}
                    <p className="text-support text-muted-foreground">
                      {String(v.evidence.rationale ?? "")}
                      {comparison?.similarity !== undefined
                        ? ` · similarity ${Math.round(comparison.similarity * 100)}%`
                        : ""}
                    </p>
                    {typeof v.evidence.evidenceUrl === "string" ? (
                      <a
                        className="text-support break-all text-primary underline underline-offset-4"
                        href={v.evidence.evidenceUrl}
                        rel="noreferrer nofollow"
                      >
                        Evidence
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="mt-10 border-t border-border pt-6" aria-labelledby="artwork-title">
          <h2 id="artwork-title" className="text-section">
            Artwork
          </h2>
          {quote.eligible && canEdit ? (
            <div className="mt-4">
              <FindArtworkForm workspaceId={membership.id} slug={membership.slug} quoteId={quote.id} />
            </div>
          ) : null}
          {!quote.eligible ? (
            <p className="mt-2 text-muted-foreground">
              Artwork is matched only for eligible quotations: verified exactly, with reuse cleared.
            </p>
          ) : null}
          {matches ? (
            <div className="mt-6">
              <MatchPanel matches={matches} />
            </div>
          ) : quote.eligible ? (
            <p className="mt-4 text-muted-foreground">No artwork ranked yet.</p>
          ) : null}
        </section>
      </article>

      <aside className="grid content-start gap-6 lg:col-span-4 lg:col-start-9">
        {canEdit ? (
          <>
            <section className="rounded-md border border-border bg-card p-6" aria-labelledby="verify-title">
              <h2 id="verify-title" className="text-section">
                Verify
              </h2>
              <p className="mt-1 mb-6 text-support text-muted-foreground">
                Check the words, author, edition and page against a primary edition or trusted facsimile.
              </p>
              <VerifyQuoteForm scope={scope} quoteId={quote.id} rawText={quote.rawText} />
            </section>
            <details className="rounded-md border border-border p-6">
              <summary className="cursor-pointer font-semibold">Edit as a new revision</summary>
              <div className="mt-6">
                <ReviseQuoteForm
                  scope={scope}
                  quoteId={quote.id}
                  defaults={{
                    rawText: quote.rawText,
                    claimedAuthor: quote.claimedAuthor,
                    work: quote.work,
                    edition: quote.edition,
                    locator: quote.locator,
                    sourceUrl: quote.sourceUrl,
                    language: quote.language,
                    topics: quote.topics,
                  }}
                />
              </div>
            </details>
            <RetireQuoteForm scope={scope} quoteId={quote.id} />
          </>
        ) : (
          <p className="text-support text-muted-foreground">
            {current
              ? "Editors, admins and owners can verify and revise quotations."
              : "This revision can no longer change."}
          </p>
        )}
      </aside>
    </div>
  );
}
