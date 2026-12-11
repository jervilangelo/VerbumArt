import { listArtworks } from "@/lib/artwork/service";
import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam } from "@/lib/http/handler";
import { jsonResponse } from "@/lib/http/responses";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/artwork">;

export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  await requireMembership(supabase, user.id, workspaceId);
  return jsonResponse({ data: await listArtworks(supabase, workspaceId) }, { requestId });
});
