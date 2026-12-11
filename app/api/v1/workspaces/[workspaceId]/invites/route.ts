import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse, jsonResponse } from "@/lib/http/responses";
import { createInviteInput } from "@/lib/workspaces/schemas";
import { createInvite, inviteUrl, listInvites, requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/invites">;

export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  await requireMembership(supabase, user.id, workspaceId);
  return jsonResponse({ data: await listInvites(supabase, workspaceId) }, { requestId });
});

/** Creates an invitation. The link is returned once; share it with the invitee directly. */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const input = await readJson(request, createInviteInput);
  await requireMembership(supabase, user.id, workspaceId);
  const invite = await createInvite(supabase, workspaceId, input);
  return dataResponse(
    {
      id: invite.id,
      emailHint: invite.emailHint,
      expiresAt: invite.expiresAt,
      url: inviteUrl(new URL(request.url).origin, invite.token),
    },
    { status: 201, requestId },
  );
});
