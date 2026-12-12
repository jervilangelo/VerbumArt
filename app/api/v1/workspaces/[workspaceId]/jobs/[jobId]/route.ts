import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { getRun } from "@/lib/posters/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/jobs/[jobId]">;

export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const jobId = parseIdParam(params.jobId, "job id");
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await getRun(supabase, workspaceId, jobId), { requestId });
});
