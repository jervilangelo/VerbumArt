import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";

import { requirePageUser } from "@/lib/auth/session";

import { findMembership } from "./service";

/**
 * Loads the signed-in user's membership for a workspace page. Deduplicated per request, so the
 * layout and page share one lookup. Unknown, deleted and foreign workspaces all render 404.
 */
export const loadWorkspacePage = cache(async (slug: string) => {
  const { supabase, user } = await requirePageUser(`/w/${encodeURIComponent(slug)}`);
  const membership = await findMembership(supabase, user.id, { slug });
  if (membership === null) notFound();
  return { supabase, user, membership };
});

/** IANA zones for pickers, with the workspace's current zone guaranteed present. */
export function timeZones(current?: string): string[] {
  const zones = Intl.supportedValuesOf("timeZone");
  return current && !zones.includes(current) ? [current, ...zones] : zones;
}
