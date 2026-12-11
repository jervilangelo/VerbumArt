import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { activateBrandingInput } from "@/lib/workspaces/schemas";
import { activateBranding, requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/branding/[brandingId]/activate">;

export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const brandingId = parseIdParam(params.brandingId, "branding id");
  const { policyVersion } = await readJson(request, activateBrandingInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await activateBranding(supabase, workspaceId, brandingId, policyVersion), {
    requestId,
  });
});
