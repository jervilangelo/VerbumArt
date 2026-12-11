import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { uploadReservationInput } from "@/lib/workspaces/schemas";
import { requireMembership, reserveUpload } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/assets/uploads">;

/**
 * Reserves an upload (§8): validates purpose, type, size and checksum, then returns a signed URL
 * that accepts exactly the reserved object. Complete it with POST …/uploads/{id}/complete.
 */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const input = await readJson(request, uploadReservationInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await reserveUpload(supabase, workspaceId, input), { status: 201, requestId });
});
