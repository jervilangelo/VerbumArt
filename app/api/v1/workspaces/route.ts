import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, readJson } from "@/lib/http/handler";
import { dataResponse, jsonResponse } from "@/lib/http/responses";
import { createWorkspaceInput } from "@/lib/workspaces/schemas";
import { createWorkspace, listMemberships } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

/** The caller's workspaces with their role. Bounded (at most 10 owned plus invitations), so no cursor yet. */
export const GET = apiRoute(async (_request, _context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  return jsonResponse({ data: await listMemberships(supabase, user.id) }, { requestId });
});

export const POST = apiRoute(async (request, _context, { requestId }) => {
  const { supabase } = await requireApiUser();
  const input = await readJson(request, createWorkspaceInput);
  return dataResponse(await createWorkspace(supabase, input), { status: 201, requestId });
});
