import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse, jsonResponse } from "@/lib/http/responses";
import { createSourceInput } from "@/lib/quotes/schemas";
import { createSource, listSources } from "@/lib/quotes/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/sources">;

export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  await requireMembership(supabase, user.id, workspaceId);
  return jsonResponse({ data: await listSources(supabase, workspaceId) }, { requestId });
});

/** Admin only. Automated access modes require recorded permission (§4.1, §8). */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const input = await readJson(request, createSourceInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await createSource(supabase, workspaceId, input), { status: 201, requestId });
});
