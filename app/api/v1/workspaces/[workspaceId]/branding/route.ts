import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse, jsonResponse } from "@/lib/http/responses";
import { brandingInput } from "@/lib/workspaces/schemas";
import { createBrandingRevision, listBranding, requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/branding">;

export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const membership = await requireMembership(supabase, user.id, workspaceId);
  const revisions = await listBranding(supabase, workspaceId);
  return jsonResponse(
    {
      data: revisions.map((revision) => ({
        ...revision,
        active: revision.id === membership.activeBrandingId,
      })),
    },
    { requestId },
  );
});

/** Creates an immutable branding revision (editor and above). Activation is a separate admin step. */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const input = await readJson(request, brandingInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await createBrandingRevision(supabase, workspaceId, input), { status: 201, requestId });
});
