import { z } from "zod";

import { findArtworkForQuote } from "@/lib/artwork/service";
import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";
// Provider calls are bounded (8 s each, run in parallel); allow headroom for ranking and writes.
export const maxDuration = 30;

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/artwork/matches">;

const input = z.strictObject({ quoteId: z.uuid(), requestKey: z.uuid() });

/**
 * Ranks public-domain and CC0 artwork for an eligible quotation (§8 POST W/artwork/matches). Runs
 * synchronously with strict budgets until the job queue exists; the request key makes retries safe.
 */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const workspaceId = parseIdParam((await context.params).workspaceId, "workspace id");
  const { quoteId, requestKey } = await readJson(request, input);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await findArtworkForQuote(supabase, workspaceId, quoteId, requestKey), {
    status: 201,
    requestId,
  });
});
