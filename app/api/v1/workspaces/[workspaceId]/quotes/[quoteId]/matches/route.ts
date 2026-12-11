import { latestMatches } from "@/lib/artwork/service";
import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { getQuote } from "@/lib/quotes/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/quotes/[quoteId]/matches">;

/** The latest ranking run for the quotation's current verification. */
export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const quoteId = parseIdParam(params.quoteId, "quote id");
  await requireMembership(supabase, user.id, workspaceId);
  const quote = await getQuote(supabase, workspaceId, quoteId);
  const verificationId = quote.verifications[0]?.id;
  return dataResponse(verificationId ? await latestMatches(supabase, workspaceId, verificationId) : null, {
    requestId,
  });
});
