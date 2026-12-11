import "server-only";

import type { PostgrestSingleResponse } from "@supabase/supabase-js";

import { disabledAiProvider } from "@/lib/ai";
import { getServerEnv } from "@/lib/env/server";
import { ApiError, fromPostgrestError } from "@/lib/http/errors";
import { ProviderError } from "@/lib/providers/http";
import type { Json } from "@/lib/supabase/database.types";
import type { AppSupabaseClient } from "@/lib/supabase/server";

import { interpretQuote } from "./interpret";
import { AicProvider } from "./providers/aic";
import { ClevelandProvider } from "./providers/cleveland";
import { RANKER_VERSION, rankArtwork } from "./rank";
import type { ArtworkProvider, ArtworkProviderId, ArtworkRecord } from "./types";

/**
 * Artwork matching service (MASTER_PLAN §3 artwork-curator). Until the job queue exists (§6,
 * Phase 9), a match run executes inside the request with strict budgets: metadata only (no image
 * downloads), at most 24 candidates, a timeout per provider and an overall deadline.
 */

const PER_PROVIDER = 12;
const PROVIDER_TIMEOUT_MS = 8_000;

function check<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw fromPostgrestError(result.error);
  return result.data;
}

async function providerFor(id: ArtworkProviderId): Promise<ArtworkProvider> {
  if (getServerEnv().environment === "test") {
    const { FixtureArtworkProvider } = await import("./providers/fixture");
    return new FixtureArtworkProvider(id);
  }
  return id === "aic" ? new AicProvider() : new ClevelandProvider();
}

const SUPPORTED: ArtworkProviderId[] = ["aic", "cleveland"];

export interface MatchRunResult {
  runId: string;
  state: string;
  candidates: number;
  passing: number;
  rejected: number;
  providerErrors: { provider: string; code: string }[];
  interpretationSource: string;
}

export async function findArtworkForQuote(
  supabase: AppSupabaseClient,
  workspaceId: string,
  quoteId: string,
  requestKey: string,
): Promise<MatchRunResult> {
  const quote = check(
    await supabase
      .from("quotation_overview")
      .select("id, raw_text, topics, eligible, verification_id")
      .eq("id", quoteId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (quote === null) throw new ApiError(404, "quote_not_found", "No such quotation.");
  if (!quote.eligible || !quote.verification_id) {
    throw new ApiError(
      409,
      "quote_not_eligible",
      "Verify the quotation and clear its reuse before finding artwork.",
    );
  }

  const [providers, workspace] = await Promise.all([
    supabase.from("artwork_providers").select("adapter, enabled").eq("workspace_id", workspaceId),
    supabase.from("workspaces").select("policy").eq("id", workspaceId).single(),
  ]);
  const enabled = check(providers)
    .filter((p) => p.enabled && SUPPORTED.includes(p.adapter as ArtworkProviderId))
    .map((p) => p.adapter as ArtworkProviderId);
  if (enabled.length === 0) throw new ApiError(409, "no_providers", "Enable an artwork provider first.");

  const policy = check(workspace).policy as {
    artwork?: { prefer?: string[]; reuseCooldownDays?: number };
  } | null;
  const topics = Array.isArray(quote.topics)
    ? quote.topics.filter((t): t is string => typeof t === "string")
    : [];
  const { interpretation, source } = await interpretQuote(quote.raw_text ?? "", topics, disabledAiProvider);

  const providerErrors: { provider: string; code: string }[] = [];
  const settled = await Promise.allSettled(
    enabled.map(async (id) => {
      const provider = await providerFor(id);
      return provider.search(
        { terms: interpretation.searchTerms, count: PER_PROVIDER },
        AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      );
    }),
  );
  const records: ArtworkRecord[] = [];
  settled.forEach((result, index) => {
    if (result.status === "fulfilled") records.push(...result.value);
    else
      providerErrors.push({
        provider: enabled[index]!,
        code: result.reason instanceof ProviderError ? result.reason.kind : "error",
      });
  });
  if (records.length === 0 && providerErrors.length === enabled.length) {
    throw new ApiError(
      503,
      "providers_unavailable",
      "The museum collections did not respond. Try again shortly.",
    );
  }

  // Destination reuse history arrives with publications (Phase 8); until then nothing is "recent".
  const { ranked, rejected } = rankArtwork(interpretation, records, {
    prefer: policy?.artwork?.prefer ?? ["paintings", "landscapes"],
    lastUsedDaysAgo: new Map(),
    cooldownDays: policy?.artwork?.reuseCooldownDays ?? 30,
  });

  const candidates = ranked.slice(0, 24).map((r, index) => ({
    provider: r.record.provider,
    externalId: r.record.externalId,
    metadata: {
      title: r.record.title,
      artist: r.record.artist,
      date: r.record.date,
      institution: r.record.institution,
      classification: r.record.classification,
      medium: r.record.medium,
      keywords: r.record.keywords.slice(0, 40),
      altText: r.record.altText,
      thumbnailUrl: thumbnailUrl(r.record),
    },
    objectUrl: r.record.objectUrl,
    imageUrl: r.record.image!.url,
    width: r.record.image!.width,
    height: r.record.image!.height,
    license: {
      code: r.record.rights.licenseCode,
      eligibility: r.record.rights.eligibility,
      evidenceUrl: r.record.rights.evidenceUrl,
      evidence: r.record.rights.evidence,
      credit: r.record.rights.credit,
    },
    rank: index + 1,
    score: r.scores.total,
    subscores: {
      semantic: r.scores.semantic,
      context: r.scores.context,
      crop: r.scores.crop,
      quality: r.scores.quality,
      recency: r.scores.recency,
    },
    passed: r.pass,
    blockers: r.blockers,
    rationale: { ...r.rationale, matchedMotifs: r.matchedMotifs },
    crop: r.crop,
  }));

  const run = check(
    await supabase.rpc("record_artwork_matches", {
      p_workspace_id: workspaceId,
      p_verification_id: quote.verification_id,
      p_request_key: requestKey,
      p_ranker_version: RANKER_VERSION,
      p_interpretation: { ...interpretation, source } as Json,
      p_candidates: candidates as unknown as Json,
    }),
  );

  return {
    runId: run.id,
    state: run.state,
    candidates: candidates.length,
    passing: candidates.filter((c) => c.passed).length,
    rejected: rejected.length,
    providerErrors,
    interpretationSource: source,
  };
}

function thumbnailUrl(record: ArtworkRecord): string | null {
  if (!record.image) return null;
  if (record.provider === "aic") return record.image.url.replace(/\/full\/\d+,\//, "/full/400,/");
  return record.image.url.replace(/_print\.jpg$/, "_web.jpg");
}

export interface MatchView {
  id: string;
  rank: number;
  score: number;
  subscores: Record<string, number>;
  passed: boolean;
  blockers: string[];
  motif: string | null;
  mismatch: string;
  title: string;
  artist: string | null;
  date: string | null;
  institution: string;
  objectUrl: string;
  thumbnailUrl: string | null;
  credit: string;
  licenseCode: string;
  eligibility: string;
  evidenceUrl: string;
}

export interface LatestMatches {
  runId: string;
  createdAt: string;
  state: string;
  matches: MatchView[];
}

/** The latest ranking run for the quotation's current verification, best first. */
export async function latestMatches(
  supabase: AppSupabaseClient,
  workspaceId: string,
  verificationId: string,
): Promise<LatestMatches | null> {
  const latest = check(
    await supabase
      .from("artwork_matches")
      .select("run_id, created_at")
      .eq("workspace_id", workspaceId)
      .eq("verification_id", verificationId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  if (latest === null) return null;

  const [run, matches] = await Promise.all([
    supabase.from("pipeline_runs").select("state").eq("id", latest.run_id).single(),
    supabase
      .from("artwork_matches")
      .select("id, rank, score, subscores, passed, blockers, rationale, artwork_id, license_id")
      .eq("run_id", latest.run_id)
      .eq("verification_id", verificationId)
      .order("rank")
      .limit(24),
  ]);
  const rows = check(matches);
  const [artworks, licenses] = await Promise.all([
    supabase
      .from("artworks")
      .select("id, metadata, object_url")
      .in(
        "id",
        rows.map((r) => r.artwork_id),
      ),
    supabase
      .from("artwork_licenses")
      .select("id, license_code, eligibility, credit, evidence_url")
      .in(
        "id",
        rows.map((r) => r.license_id),
      ),
  ]);
  const artworkById = new Map(check(artworks).map((a) => [a.id, a]));
  const licenseById = new Map(check(licenses).map((l) => [l.id, l]));

  return {
    runId: latest.run_id,
    createdAt: latest.created_at,
    state: check(run).state,
    matches: rows.map((row) => {
      const artwork = artworkById.get(row.artwork_id);
      const license = licenseById.get(row.license_id);
      const meta = (artwork?.metadata ?? {}) as Record<string, unknown>;
      const rationale = (row.rationale ?? {}) as Record<string, unknown>;
      return {
        id: row.id,
        rank: row.rank,
        score: Number(row.score),
        subscores: row.subscores as Record<string, number>,
        passed: row.passed,
        blockers: Array.isArray(row.blockers) ? (row.blockers as string[]) : [],
        motif: typeof rationale.motif === "string" ? rationale.motif : null,
        mismatch: typeof rationale.mismatch === "string" ? rationale.mismatch : "",
        title: String(meta.title ?? "Untitled"),
        artist: typeof meta.artist === "string" ? meta.artist : null,
        date: typeof meta.date === "string" ? meta.date : null,
        institution: String(meta.institution ?? ""),
        objectUrl: artwork?.object_url ?? "",
        thumbnailUrl: typeof meta.thumbnailUrl === "string" ? meta.thumbnailUrl : null,
        credit: license?.credit ?? "",
        licenseCode: license?.license_code ?? "unknown",
        eligibility: license?.eligibility ?? "blocked",
        evidenceUrl: license?.evidence_url ?? "",
      };
    }),
  };
}

export interface ArtworkLibraryItem {
  id: string;
  provider: string;
  title: string;
  artist: string | null;
  date: string | null;
  institution: string;
  objectUrl: string;
  thumbnailUrl: string | null;
  credit: string | null;
  licenseCode: string | null;
  eligibility: string | null;
  checkedAt: string;
}

/** Artworks seen by this workspace's ranking runs, newest first, with their latest license evidence. */
export async function listArtworks(
  supabase: AppSupabaseClient,
  workspaceId: string,
): Promise<ArtworkLibraryItem[]> {
  const rows = check(
    await supabase
      .from("artworks")
      .select("id, provider_id, metadata, object_url, checked_at")
      .eq("workspace_id", workspaceId)
      .order("checked_at", { ascending: false })
      .limit(48),
  );
  if (rows.length === 0) return [];
  const [providers, licenses] = await Promise.all([
    supabase.from("artwork_providers").select("id, adapter").eq("workspace_id", workspaceId),
    supabase
      .from("artwork_licenses")
      .select("artwork_id, license_code, eligibility, credit, checked_at")
      .in(
        "artwork_id",
        rows.map((r) => r.id),
      )
      .order("checked_at", { ascending: false }),
  ]);
  const adapter = new Map(check(providers).map((p) => [p.id, p.adapter]));
  const latest = new Map<string, { license_code: string; eligibility: string; credit: string }>();
  for (const l of check(licenses)) if (!latest.has(l.artwork_id)) latest.set(l.artwork_id, l);
  return rows.map((row) => {
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const license = latest.get(row.id);
    return {
      id: row.id,
      provider: adapter.get(row.provider_id) ?? "",
      title: String(meta.title ?? "Untitled"),
      artist: typeof meta.artist === "string" ? meta.artist : null,
      date: typeof meta.date === "string" ? meta.date : null,
      institution: String(meta.institution ?? ""),
      objectUrl: row.object_url,
      thumbnailUrl: typeof meta.thumbnailUrl === "string" ? meta.thumbnailUrl : null,
      credit: license?.credit ?? null,
      licenseCode: license?.license_code ?? null,
      eligibility: license?.eligibility ?? null,
      checkedAt: row.checked_at,
    };
  });
}
