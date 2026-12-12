import "server-only";

import type { PostgrestSingleResponse } from "@supabase/supabase-js";
import { z } from "zod";

import { ApiError, fromPostgrestError } from "@/lib/http/errors";
import type { AppSupabaseClient } from "@/lib/supabase/server";

/** Studio, poster revisions and render runs (MASTER_PLAN §8: Studio, Preview/editor, Queue). */

function check<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw fromPostgrestError(result.error);
  return result.data;
}

export const FOCI = ["center", "top", "bottom", "left", "right"] as const;

export const posterRequestInput = z.strictObject({
  matchId: z.uuid({ error: "Choose an artwork." }),
  templateId: z.uuid({ error: "Choose a template." }),
  focus: z.enum(FOCI).default("center"),
  requestKey: z.uuid(),
});
export type PosterRequestInput = z.infer<typeof posterRequestInput>;

export const posterListQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  status: z.enum(["all", "passed", "review", "failed", "pending"]).default("all"),
});

export interface StudioQuote {
  quoteId: string;
  text: string;
  author: string;
  matches: {
    matchId: string;
    title: string;
    credit: string;
    thumbnailUrl: string | null;
    score: number;
  }[];
}

/** Eligible quotations whose current verification has passing, rights-eligible artwork matches. */
export async function studioOptions(
  supabase: AppSupabaseClient,
  workspaceId: string,
): Promise<{ quotes: StudioQuote[]; templates: { id: string; slug: string; revision: number }[] }> {
  const [quotes, templates] = await Promise.all([
    supabase
      .from("quotation_overview")
      .select("id, raw_text, claimed_author, verification_id")
      .eq("workspace_id", workspaceId)
      .eq("eligible", true)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("poster_templates")
      .select("id, slug, revision")
      .eq("workspace_id", workspaceId)
      .eq("enabled", true)
      .order("slug"),
  ]);
  const eligible = check(quotes).filter((q) => q.verification_id);
  if (eligible.length === 0) return { quotes: [], templates: check(templates) };

  const matches = check(
    await supabase
      .from("artwork_matches")
      .select("id, verification_id, artwork_id, license_id, score, created_at")
      .eq("workspace_id", workspaceId)
      .eq("passed", true)
      .in(
        "verification_id",
        eligible.map((q) => q.verification_id!),
      )
      .order("score", { ascending: false })
      .limit(300),
  );
  const [artworks, licenses] = await Promise.all([
    matches.length
      ? supabase
          .from("artworks")
          .select("id, metadata")
          .in("id", [...new Set(matches.map((m) => m.artwork_id))])
      : Promise.resolve({ data: [], error: null }),
    matches.length
      ? supabase
          .from("artwork_licenses")
          .select("id, eligibility, credit")
          .in("id", [...new Set(matches.map((m) => m.license_id))])
      : Promise.resolve({ data: [], error: null }),
  ]);
  const artworkById = new Map(
    (artworks.data ?? []).map((a) => [a.id, a.metadata as Record<string, unknown>]),
  );
  const licenseById = new Map((licenses.data ?? []).map((l) => [l.id, l]));

  return {
    templates: check(templates),
    quotes: eligible
      .map((q) => {
        const seen = new Set<string>();
        const options = matches
          .filter(
            (m) =>
              m.verification_id === q.verification_id &&
              licenseById.get(m.license_id)?.eligibility === "eligible",
          )
          .filter((m) => (seen.has(m.artwork_id) ? false : (seen.add(m.artwork_id), true)))
          .slice(0, 6)
          .map((m) => {
            const meta = artworkById.get(m.artwork_id) ?? {};
            return {
              matchId: m.id,
              title: String(meta.title ?? "Untitled"),
              credit: licenseById.get(m.license_id)?.credit ?? "",
              thumbnailUrl: typeof meta.thumbnailUrl === "string" ? meta.thumbnailUrl : null,
              score: Number(m.score),
            };
          });
        return { quoteId: q.id!, text: q.raw_text ?? "", author: q.claimed_author ?? "", matches: options };
      })
      .filter((q) => q.matches.length > 0),
  };
}

export async function requestPoster(
  supabase: AppSupabaseClient,
  workspaceId: string,
  input: PosterRequestInput,
) {
  const run = check(
    await supabase.rpc("request_poster_render", {
      p_workspace_id: workspaceId,
      p_match_id: input.matchId,
      p_template_id: input.templateId,
      p_request_key: input.requestKey,
      p_focus: input.focus,
    }),
  );
  return { jobId: run.id, runId: run.id, state: run.state };
}

export interface RunView {
  id: string;
  state: string;
  createdAt: string;
  finishedAt: string | null;
  posterId: string | null;
  code: string | null;
}

/** Poster runs, newest first (§8 W/jobs). */
export async function listRuns(
  supabase: AppSupabaseClient,
  workspaceId: string,
  limit = 20,
): Promise<RunView[]> {
  const rows = check(
    await supabase
      .from("pipeline_runs")
      .select("id, state, created_at, finished_at, summary")
      .eq("workspace_id", workspaceId)
      .eq("kind", "poster")
      .order("created_at", { ascending: false })
      .limit(limit),
  );
  return rows.map((r) => {
    const summary = (r.summary ?? {}) as Record<string, unknown>;
    return {
      id: r.id,
      state: r.state,
      createdAt: r.created_at,
      finishedAt: r.finished_at,
      posterId: typeof summary.posterId === "string" ? summary.posterId : null,
      code: typeof summary.code === "string" ? summary.code : null,
    };
  });
}

export async function getRun(
  supabase: AppSupabaseClient,
  workspaceId: string,
  runId: string,
): Promise<RunView> {
  const run = (await listRuns(supabase, workspaceId, 50)).find((r) => r.id === runId);
  if (!run) throw new ApiError(404, "job_not_found", "No such job.");
  return run;
}

export interface PosterSummary {
  id: string;
  qcStatus: string;
  createdAt: string;
  quoteText: string;
  attribution: string;
  sha256: string;
}

function encodeCursor(row: { createdAt: string; id: string }) {
  return Buffer.from(JSON.stringify([row.createdAt, row.id]), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const [createdAt, id] = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as unknown[];
    if (
      typeof createdAt === "string" &&
      !Number.isNaN(Date.parse(createdAt)) &&
      typeof id === "string" &&
      /^[0-9a-f-]{36}$/.test(id)
    ) {
      return { createdAt, id };
    }
  } catch {
    // fall through
  }
  throw new ApiError(400, "invalid_cursor", "The page cursor is not valid.");
}

export async function listPosters(
  supabase: AppSupabaseClient,
  workspaceId: string,
  query: z.infer<typeof posterListQuery>,
): Promise<{ data: PosterSummary[]; nextCursor?: string }> {
  let request = supabase
    .from("generated_posters")
    .select("id, qc_status, created_at, manifest, sha256")
    .eq("workspace_id", workspaceId);
  if (query.status !== "all") request = request.eq("qc_status", query.status);
  if (query.cursor) {
    const { createdAt, id } = decodeCursor(query.cursor);
    request = request.or(`created_at.lt.${createdAt},and(created_at.eq.${createdAt},id.lt.${id})`);
  }
  const rows = check(
    await request
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(query.limit + 1),
  );
  const page = rows.slice(0, query.limit).map((r) => {
    const manifest = (r.manifest ?? {}) as { text?: { quote?: string; attribution?: string } };
    return {
      id: r.id,
      qcStatus: r.qc_status,
      createdAt: r.created_at,
      quoteText: manifest.text?.quote ?? "",
      attribution: manifest.text?.attribution ?? "",
      sha256: r.sha256,
    };
  });
  const last = page.at(-1);
  return rows.length > query.limit && last ? { data: page, nextCursor: encodeCursor(last) } : { data: page };
}

export interface PosterDetail extends PosterSummary {
  matchId: string;
  templateId: string;
  manifest: {
    layout?: Record<string, unknown>;
    inputs?: { crop?: { x: number; y: number; size: number } };
    adjustments?: Record<string, boolean>;
    renderer?: { version?: string };
    warnings?: string[];
  };
}

export async function getPosterDetail(
  supabase: AppSupabaseClient,
  workspaceId: string,
  posterId: string,
): Promise<PosterDetail> {
  const row = check(
    await supabase
      .from("generated_posters")
      .select("id, qc_status, created_at, manifest, sha256, match_id, template_id")
      .eq("workspace_id", workspaceId)
      .eq("id", posterId)
      .maybeSingle(),
  );
  if (row === null) throw new ApiError(404, "poster_not_found", "No such poster.");
  const manifest = (row.manifest ?? {}) as PosterDetail["manifest"] & {
    text?: { quote?: string; attribution?: string };
  };
  return {
    id: row.id,
    qcStatus: row.qc_status,
    createdAt: row.created_at,
    quoteText: manifest.text?.quote ?? "",
    attribution: manifest.text?.attribution ?? "",
    sha256: row.sha256,
    matchId: row.match_id,
    templateId: row.template_id,
    manifest,
  };
}
