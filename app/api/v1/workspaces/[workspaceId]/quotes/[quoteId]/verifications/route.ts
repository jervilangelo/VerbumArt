import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse, jsonResponse } from "@/lib/http/responses";
import { getQuote, verifyQuote } from "@/lib/quotes/service";
import { verificationInput } from "@/lib/quotes/verification";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/quotes/[quoteId]/verifications">;

async function ids(context: Context) {
  const params = await context.params;
  return {
    workspaceId: parseIdParam(params.workspaceId, "workspace id"),
    quoteId: parseIdParam(params.quoteId, "quote id"),
  };
}

export const GET = apiRoute<Context>(async (_request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const { workspaceId, quoteId } = await ids(context);
  await requireMembership(supabase, user.id, workspaceId);
  return jsonResponse(
    { data: (await getQuote(supabase, workspaceId, quoteId)).verifications },
    { requestId },
  );
});

/**
 * Records an editor's offline review against a named edition (§8 "offline review allowed"). The
 * comparison of excerpt and quotation decides exact, edited or paraphrase; the database refuses an
 * "exact" result that is not word for word. Automated edition lookup arrives with the job queue.
 */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const { workspaceId, quoteId } = await ids(context);
  const input = await readJson(request, verificationInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await verifyQuote(supabase, workspaceId, quoteId, input), { status: 201, requestId });
});
