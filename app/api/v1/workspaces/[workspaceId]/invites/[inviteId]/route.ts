import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam } from "@/lib/http/handler";
import { noContent } from "@/lib/http/responses";
import { requireMembership, revokeInvite } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/invites/[inviteId]">;

export const DELETE = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const inviteId = parseIdParam(params.inviteId, "invite id");
  await requireMembership(supabase, user.id, workspaceId);
  await revokeInvite(supabase, workspaceId, inviteId);
  return noContent(requestId);
});
