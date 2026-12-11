import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse, noContent } from "@/lib/http/responses";
import { deleteWorkspaceInput, updateWorkspaceInput } from "@/lib/workspaces/schemas";
import { deleteWorkspace, requireMembership, updateWorkspace } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]">;

export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  return dataResponse(await requireMembership(supabase, user.id, workspaceId), { requestId });
});

export const PATCH = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const input = await readJson(request, updateWorkspaceInput);
  return dataResponse(await updateWorkspace(supabase, workspaceId, input), { requestId });
});

/** Soft-deletes the workspace. Owner only, with a sign-in from the last ten minutes. */
export const DELETE = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const input = await readJson(request, deleteWorkspaceInput);
  await deleteWorkspace(supabase, workspaceId, input.confirmSlug);
  return noContent(requestId);
});
