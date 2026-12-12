import { z } from "zod";

import { requireApiUser } from "@/lib/auth/session";
import { apiRoute, parseIdParam, readJson } from "@/lib/http/handler";
import { dataResponse } from "@/lib/http/responses";
import { resolveFlag } from "@/lib/quality/service";
import { requireMembership } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/v1/workspaces/[workspaceId]/posters/[posterId]/flags">;

const input = z.strictObject({
  flag: z.string().regex(/^[a-z_]{1,40}$/),
  evidence: z
    .string()
    .trim()
    .min(10, { error: "Explain, in at least 10 characters, why this is acceptable." })
    .max(2000),
});

/** Resolves a soft quality flag with evidence (editor). Hard failures are refused by the database. */
export const POST = apiRoute<Context>(async (request, context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const params = await context.params;
  const workspaceId = parseIdParam(params.workspaceId, "workspace id");
  const posterId = parseIdParam(params.posterId, "poster id");
  const { flag, evidence } = await readJson(request, input);
  await requireMembership(supabase, user.id, workspaceId);
  return dataResponse(await resolveFlag(supabase, workspaceId, posterId, flag, evidence), { requestId });
});
