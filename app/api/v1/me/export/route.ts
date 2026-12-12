import { requireApiUser } from "@/lib/auth/session";
import { apiRoute } from "@/lib/http/handler";
import { getProfile, listMemberships } from "@/lib/workspaces/service";

export const dynamic = "force-dynamic";

/**
 * Personal data export (§8 Account): the caller's profile and memberships as a JSON download.
 * Workspace content belongs to the workspace and is not part of a personal export.
 */
export const GET = apiRoute(async (_request, _context, { requestId }) => {
  const { supabase, user } = await requireApiUser();
  const [profile, memberships] = await Promise.all([
    getProfile(supabase, user.id),
    listMemberships(supabase, user.id),
  ]);
  const body = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email },
    profile,
    memberships: memberships.map((m) => ({
      workspace: m.name,
      slug: m.slug,
      role: m.role,
      canPublish: m.canPublish,
      joinedWorkspaceId: m.id,
    })),
  };
  return new Response(JSON.stringify(body, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="verbumart-account.json"',
      "cache-control": "no-store",
      "x-request-id": requestId,
    },
  });
});
