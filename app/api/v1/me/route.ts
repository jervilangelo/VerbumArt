import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, readJson } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { updateProfileInput } from "@/lib/workspaces/schemas";
import { getProfile, updateProfile } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

export const GET = apiRoute(async (_request, _context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const profile = await getProfile(supabase, user.id);
  return dataResponse({ ...profile, email: user.email }, { requestId });
});

export const PATCH = apiRoute(async (request, _context, { requestId }) => {
  const { supabase } = await requireApiUser();
  const input = await readJson(request, updateProfileInput);
  return dataResponse(await updateProfile(supabase, input), { requestId });
});
