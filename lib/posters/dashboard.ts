import "server-only";

import { publishingPolicy, upcomingSlots, type PublishingPolicy, type Slot } from "@/lib/calendar/slots";
import { fromPostgrestError } from "@/lib/http/errors";
import type { AppSupabaseClient } from "@/lib/supabase/server";

import { listPosters, listRuns, type PosterSummary, type RunView } from "./service";

/**
 * Read models for the overview, calendar, queue and history pages (MASTER_PLAN §8). Publishing is
 * not implemented until Phase 8, so these report a fixture publishing status derived from policy:
 * slots are shown, and drafts are listed for review, but nothing can be scheduled or sent.
 */

export async function workspacePublishing(
  supabase: AppSupabaseClient,
  workspaceId: string,
): Promise<PublishingPolicy> {
  const { data, error } = await supabase
    .from("workspaces")
    .select("policy")
    .eq("id", workspaceId)
    .maybeSingle();
  if (error) throw fromPostgrestError(error);
  return publishingPolicy(data?.policy);
}

export interface WorkspaceSummary {
  publishing: PublishingPolicy;
  nextSlot: Slot | null;
  pendingRuns: number;
  needsReview: number;
  readyDrafts: number;
  recentRuns: RunView[];
}

export async function workspaceSummary(
  supabase: AppSupabaseClient,
  workspaceId: string,
  now = new Date(),
): Promise<WorkspaceSummary> {
  const counts = (status: string) =>
    supabase
      .from("generated_posters")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("qc_status", status);
  const [publishing, runs, review, passed] = await Promise.all([
    workspacePublishing(supabase, workspaceId),
    listRuns(supabase, workspaceId, 20),
    counts("review"),
    counts("passed"),
  ]);
  if (review.error) throw fromPostgrestError(review.error);
  if (passed.error) throw fromPostgrestError(passed.error);
  return {
    publishing,
    nextSlot: upcomingSlots(publishing.schedules, now, 1)[0] ?? null,
    pendingRuns: runs.filter((r) => r.state === "queued" || r.state === "running").length,
    needsReview: review.count ?? 0,
    readyDrafts: passed.count ?? 0,
    recentRuns: runs.slice(0, 5),
  };
}

/** QC-passed poster revisions awaiting publication review (§8 Queue). */
export async function queueDrafts(
  supabase: AppSupabaseClient,
  workspaceId: string,
  cursor?: string,
): Promise<{ data: PosterSummary[]; nextCursor?: string }> {
  return listPosters(supabase, workspaceId, { status: "passed", limit: 12, ...(cursor ? { cursor } : {}) });
}
