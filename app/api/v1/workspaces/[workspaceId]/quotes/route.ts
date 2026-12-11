import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, parseInput, readJson } from "@/lib/http/handler";
import { dataResponse, jsonResponse } from "@/lib/http/responses";
import { quoteInput, quoteListQuery } from "@/lib/quotes/schemas";
import { createQuote, listQuotes } from "@/lib/quotes/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/quotes">;

/** `?cursor&limit(≤50)&filter=current|eligible|review|retired` → `{data, nextCursor?}` (§8). */
export const GET = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const query = parseInput(quoteListQuery, Object.fromEntries(new URL(request.url).searchParams));
  await requireMembership(supabase, user.id, workspaceId);
  return jsonResponse(await listQuotes(supabase, workspaceId, query), { requestId });
});

/** Manual import of a cited quotation (editor). Returns duplicate hints (§8). */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const input = await readJson(request, quoteInput);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await createQuote(supabase, workspaceId, input), { status: 201, requestId });
});
