import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { noContent } from "@/lib/http/responses";
import { updateMemberInput } from "@/lib/workspaces/schemas";
import { listMembers, removeMember, requireMembership, updateMember } from "@/lib/workspaces/service";
import { dataResponse } from "@/lib/http/responses";
import { ApiError } from "@/lib/http/errors";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/members/[memberId]">;

async function ids(context: Context) {
  const params = await context.params;
  return {
    workspaceId: parseIdParam(params.workspaceId, "workspace id"),
    memberId: parseIdParam(params.memberId, "member id"),
  };
}

export const PATCH = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const { workspaceId, memberId } = await ids(context);
  const input = await readJson(request, updateMemberInput);
  await requireMembership(supabase, user.id, workspaceId);
  await updateMember(supabase, workspaceId, memberId, input);
  const member = (await listMembers(supabase, workspaceId)).find((m) => m.id === memberId);
  if (!member) throw new ApiError(404, "member_not_found", "No such member.");
  return dataResponse(member, { requestId });
});

export const DELETE = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const { workspaceId, memberId } = await ids(context);
  await requireMembership(supabase, user.id, workspaceId);
  await removeMember(supabase, workspaceId, memberId);
  return noContent(requestId);
});
