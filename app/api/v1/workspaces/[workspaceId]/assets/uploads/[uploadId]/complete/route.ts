import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { completeUpload, requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/assets/uploads/[uploadId]/complete">;

/** Verifies checksum, file signature, size and type of the uploaded bytes before they can be used. */
export const POST = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const uploadId = parseIdParam(params.uploadId, "upload id");
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await completeUpload(supabase, workspaceId, uploadId), { requestId });
});
