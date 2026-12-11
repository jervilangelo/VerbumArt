import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, readJson } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { acceptInviteInput } from "@/lib/workspaces/schemas";
import { acceptInvite } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

/** Single use, for the intended verified email only (§8). */
export const POST = apiRoute(async (request, _context, { requestId }) => {
  const { supabase } = await requireApiUser();
  const { token } = await readJson(request, acceptInviteInput);
  return dataResponse(await acceptInvite(supabase, token), { requestId });
});
