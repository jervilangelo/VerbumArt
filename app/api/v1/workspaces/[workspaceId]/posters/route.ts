import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, parseInput, readJson } from "@/lib/http/handler";
import { dataResponse, jsonResponse } from "@/lib/http/responses";
import { listPosters, posterListQuery, posterRequestInput, requestPoster } from "@/lib/posters/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/posters">;

/** Poster revisions, newest first: `?cursor&limit(≤50)&status` → `{data, nextCursor?}`. */
export const GET = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const query = parseInput(posterListQuery, Object.fromEntries(new URL(request.url).searchParams));
  await requireMembership(supabase, user.id, workspaceId);
  return jsonResponse(await listPosters(supabase, workspaceId, query), { requestId });
});

/** Queues a render (§8): 202 with `{jobId, runId, state}`. Retries with the same key are safe. */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const input = await readJson(request, posterRequestInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await requestPoster(supabase, workspaceId, input), { status: 202, requestId });
});
