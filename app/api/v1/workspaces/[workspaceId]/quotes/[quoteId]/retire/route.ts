import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { noContent } from "@/lib/http/responses";
import { retireQuoteInput } from "@/lib/quotes/schemas";
import { retireQuote } from "@/lib/quotes/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/quotes/[quoteId]/retire">;

export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const quoteId = parseIdParam(params.quoteId, "quote id");
  const { reason } = await readJson(request, retireQuoteInput);
  await requireMembership(supabase, user.id, workspaceId);
  await retireQuote(supabase, workspaceId, quoteId, reason);
  return noContent(requestId);
});
