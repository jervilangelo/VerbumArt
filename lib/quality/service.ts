import "server-only";

import type { PostgrestSingleResponse } from "@supabase/supabase-js";

import { ApiError, fromPostgrestError } from "@/lib/http/errors";
import type { AppSupabaseClient } from "@/lib/supabase/server";

/** Poster quality reads and editorial flag resolution (MASTER_PLAN §4, §8 W/posters/{id}/preview). */

function check<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw fromPostgrestError(result.error);
  return result.data;
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

export interface PosterQualityView {
  id: string;
  qcStatus: string;
  sha256: string;
  width: number;
  height: number;
  createdAt: string;
  previewUrl: string | null;
  previewExpiresAt: string | null;
  latestCheck: null | {
    id: string;
    attempt: number;
    verdict: string;
    hardFailures: string[];
    softFlags: string[];
    resolvedFlags: { flag: string; evidence: string; createdAt: string }[];
    metrics: Record<string, unknown>;
    createdAt: string;
  };
}

const PREVIEW_SECONDS = 300;

export async function getPosterQuality(
  supabase: AppSupabaseClient,
  workspaceId: string,
  posterId: string,
): Promise<PosterQualityView> {
  const poster = check(
    await supabase
      .from("generated_posters")
      .select("id, qc_status, sha256, width, height, asset_path, created_at")
      .eq("id", posterId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (poster === null) throw new ApiError(404, "poster_not_found", "No such poster.");

  const latest = check(
    await supabase
      .from("poster_quality_checks")
      .select("id, attempt, verdict, hard_failures, soft_flags, metrics, created_at")
      .eq("poster_id", posterId)
      .order("seq", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  const resolutions = latest
    ? check(
        await supabase
          .from("poster_flag_resolutions")
          .select("flag, evidence, created_at")
          .eq("check_id", latest.id),
      )
    : [];

  // Five-minute signed preview (§5); never stored.
  const { data: signed } = await supabase.storage
    .from("posters")
    .createSignedUrl(poster.asset_path, PREVIEW_SECONDS);

  return {
    id: poster.id,
    qcStatus: poster.qc_status,
    sha256: poster.sha256,
    width: poster.width,
    height: poster.height,
    createdAt: poster.created_at,
    previewUrl: signed?.signedUrl ?? null,
    previewExpiresAt: signed ? new Date(Date.now() + PREVIEW_SECONDS * 1000).toISOString() : null,
    latestCheck: latest && {
      id: latest.id,
      attempt: latest.attempt,
      verdict: latest.verdict,
      hardFailures: strings(latest.hard_failures),
      softFlags: strings(latest.soft_flags),
      resolvedFlags: resolutions.map((r) => ({
        flag: r.flag,
        evidence: r.evidence,
        createdAt: r.created_at,
      })),
      metrics: (latest.metrics ?? {}) as Record<string, unknown>,
      createdAt: latest.created_at,
    },
  };
}

export async function resolveFlag(
  supabase: AppSupabaseClient,
  workspaceId: string,
  posterId: string,
  flag: string,
  evidence: string,
): Promise<{ qcStatus: string }> {
  await getPosterQuality(supabase, workspaceId, posterId);
  const row = check(
    await supabase.rpc("resolve_quality_flag", { p_poster_id: posterId, p_flag: flag, p_evidence: evidence }),
  );
  return { qcStatus: row.qc_status };
}
