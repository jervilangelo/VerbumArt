import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { updateSourceInput } from "@/lib/quotes/schemas";
import { updateSource } from "@/lib/quotes/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/sources/[sourceId]">;

export const PATCH = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const sourceId = parseIdParam(params.sourceId, "source id");
  const input = await readJson(request, updateSourceInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await updateSource(supabase, workspaceId, sourceId, input), { requestId });
});
