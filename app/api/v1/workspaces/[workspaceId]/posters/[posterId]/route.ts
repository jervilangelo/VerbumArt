import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { getPosterQuality } from "@/lib/quality/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/posters/[posterId]">;

/** Poster, latest quality check with resolutions, and a five-minute signed preview URL (§8). */
export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const posterId = parseIdParam(params.posterId, "poster id");
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await getPosterQuality(supabase, workspaceId, posterId), { requestId });
});
