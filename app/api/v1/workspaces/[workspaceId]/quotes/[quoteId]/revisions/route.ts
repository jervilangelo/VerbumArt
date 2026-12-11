import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { reviseQuoteInput } from "@/lib/quotes/schemas";
import { reviseQuote } from "@/lib/quotes/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/quotes/[quoteId]/revisions">;

/** Creates a new immutable revision; the previous one keeps its evidence. */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const quoteId = parseIdParam(params.quoteId, "quote id");
  const input = await readJson(request, reviseQuoteInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await reviseQuote(supabase, workspaceId, quoteId, input), { status: 201, requestId });
});
