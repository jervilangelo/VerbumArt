import { apiRoute } from "@/lib/http/handler";
import { noContent } from "@/lib/http/responses";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** POST /api/v1/auth/logout: ends the session and clears its cookies. Idempotent. */
export const POST = apiRoute(async (_request, _context, { requestId }) => {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  return noContent(requestId);
});
