import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { QcBadge } from "@/components/posters/qc-badge";
import { ApiError } from "@/lib/http/errors";
import { getPosterDetail } from "@/lib/posters/service";
import { getPosterQuality } from "@/lib/quality/service";
import { atLeast } from "@/lib/workspaces/roles";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

import { RerenderForm, ResolveFlagForm } from "./poster-forms";

export const metadata: Metadata = { title: "Poster" };

const GATE_LABELS: Record<string, string> = {
  dimensions: "Wrong output dimensions",
  network_requests: "Network request during render",
  quote_text_mismatch: "Rendered text differs from the verified quotation",
  attribution_mismatch: "Rendered attribution differs from the citation",
  quote_overflow: "Quotation does not fit",
  attribution_overflow: "Attribution does not fit",
  text_out_of_bounds: "Text outside its region",
  text_collision: "Text overlaps",
  missing_glyphs: "Missing glyphs",
  contrast_below_minimum: "Text contrast below the minimum",
  upscale_beyond_limit: "Artwork upscaled too far",
  quote_not_eligible: "Quotation no longer eligible",
  rights_not_eligible: "Artwork rights not eligible",
  duplicate_quote: "Quotation used recently",
  artwork_recently_used: "Artwork used recently",
  match_not_passed: "Artwork match did not pass",
  weak_pairing: "Weak quotation–artwork pairing",
  text_panel_variant: "Text panel added for contrast",
  quote_at_floor_size: "Quotation at minimum type size",
  rights_evidence_stale: "Rights evidence is old",
};

const label = (gate: string) => GATE_LABELS[gate] ?? gate.replaceAll("_", " ");

export default async function PosterPage(props: PageProps<"/w/[slug]/posters/[posterId]">) {
  const { slug, posterId } = await props.params;
  const { supabase, membership } = await loadWorkspacePage(slug);
  if (!/^[0-9a-f-]{36}$/i.test(posterId)) notFound();
  let detail, quality;
  try {
    [detail, quality] = await Promise.all([
      getPosterDetail(supabase, membership.id, posterId),
      getPosterQuality(supabase, membership.id, posterId),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const base = `/w/${membership.slug}`;
  const canEdit = atLeast(membership.role, "editor");
  const check = quality.latestCheck;
  const resolved = new Set(check?.resolvedFlags.map((r) => r.flag) ?? []);
  const crop = detail.manifest.inputs?.crop;
  const adjustments = Object.entries(detail.manifest.adjustments ?? {})
    .filter(([, on]) => on)
    .map(([name]) => name);

  return (
    <div className="grid gap-8">
      <p className="text-support">
        <Link className="text-primary underline underline-offset-4" href={`${base}/posters`}>
          ← All posters
        </Link>
      </p>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <section aria-labelledby="preview-title" className="grid content-start gap-3">
          <h2 id="preview-title" className="text-section">
            Preview
          </h2>
          {quality.previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={quality.previewUrl}
              alt={`Poster: “${detail.quoteText}” — ${detail.attribution}`}
              width={quality.width}
              height={quality.height}
              className="h-auto w-full max-w-[640px] border border-border"
              data-testid="poster-preview"
            />
          ) : (
            <div className="grid aspect-square w-full max-w-[640px] place-items-center border border-dashed border-border text-muted-foreground">
              Preview unavailable. Reload to request a new link.
            </div>
          )}
          <p className="text-support text-muted-foreground">
            Preview link expires after five minutes; reload the page for a fresh one. {quality.width}×
            {quality.height} px · SHA-256 <code className="break-all">{detail.sha256.slice(0, 16)}…</code>
          </p>
        </section>

        <div className="grid content-start gap-8">
          <section aria-labelledby="qc-title" className="grid gap-3">
            <div className="flex items-center gap-3">
              <h2 id="qc-title" className="text-section">
                Quality
              </h2>
              <QcBadge status={quality.qcStatus} />
            </div>
            {!check ? (
              <p className="text-muted-foreground">No quality check recorded yet.</p>
            ) : (
              <>
                <p className="text-support text-muted-foreground">
                  Attempt {check.attempt}, checked {new Date(check.createdAt).toLocaleString()}.
                </p>
                {check.hardFailures.length > 0 ? (
                  <div>
                    <h3 className="font-semibold">Blocking failures</h3>
                    <p className="text-support text-muted-foreground">
                      These cannot be overridden. Re-render with another crop or artwork.
                    </p>
                    <ul className="mt-2 list-disc pl-5" data-testid="hard-failures">
                      {check.hardFailures.map((g) => (
                        <li key={g}>{label(g)}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-support">Every blocking gate passed.</p>
                )}
                {check.softFlags.length > 0 ? (
                  <div className="grid gap-3">
                    <h3 className="font-semibold">Flags for editorial review</h3>
                    <ul className="grid gap-3" data-testid="soft-flags">
                      {check.softFlags.map((flag) => {
                        const resolution = check.resolvedFlags.find((r) => r.flag === flag);
                        return (
                          <li key={flag} className="grid gap-2 rounded-md border border-border p-3">
                            <span className="font-semibold">{label(flag)}</span>
                            {resolution ? (
                              <span className="text-support text-muted-foreground">
                                Resolved: {resolution.evidence}
                              </span>
                            ) : canEdit && check.hardFailures.length === 0 ? (
                              <ResolveFlagForm
                                workspaceId={membership.id}
                                slug={membership.slug}
                                posterId={detail.id}
                                flag={flag}
                              />
                            ) : (
                              <span className="text-support text-muted-foreground">Unresolved.</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
                {resolved.size === 0 && check.softFlags.length === 0 && check.hardFailures.length === 0 ? (
                  <p className="text-support">No flags.</p>
                ) : null}
              </>
            )}
          </section>

          <section aria-labelledby="layout-title" className="grid gap-3">
            <h2 id="layout-title" className="text-section">
              Layout
            </h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-support">
              <dt className="text-muted-foreground">Crop</dt>
              <dd>{crop ? `${crop.size} px square at ${crop.x}, ${crop.y}` : "Default"}</dd>
              <dt className="text-muted-foreground">Adjustments</dt>
              <dd>{adjustments.length ? adjustments.join(", ") : "None"}</dd>
              <dt className="text-muted-foreground">Renderer</dt>
              <dd>{detail.manifest.renderer?.version ?? "unknown"}</dd>
            </dl>
            {canEdit ? (
              <RerenderForm
                workspaceId={membership.id}
                slug={membership.slug}
                matchId={detail.matchId}
                templateId={detail.templateId}
              />
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
