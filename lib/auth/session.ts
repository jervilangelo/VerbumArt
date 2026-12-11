import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ApiError } from "@/lib/http/errors";
import {
  createSupabaseServerClient,
  isSupabaseConfigured,
  type AppSupabaseClient,
} from "@/lib/supabase/server";

export interface SessionUser {
  id: string;
  email: string | null;
}

/**
 * The signed-in user, from verified JWT claims (getClaims verifies the signature, refreshing the
 * session first when it is about to expire). Returns null when there is no valid session.
 */
export async function getSessionUser(supabase: AppSupabaseClient): Promise<SessionUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const email = typeof data.claims.email === "string" ? data.claims.email : null;
  return { id: data.claims.sub, email };
}

/** For route handlers: the user or a 401 in the §8 envelope. */
export async function requireApiUser(): Promise<{ supabase: AppSupabaseClient; user: SessionUser }> {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser(supabase);
  if (user === null) throw new ApiError(401, "unauthenticated", "Sign in to continue.");
  return { supabase, user };
}

/** For pages and server actions: the user, or a redirect to sign-in that returns here. */
export async function requirePageUser(
  returnTo: string,
): Promise<{ supabase: AppSupabaseClient; user: SessionUser }> {
  if (!isSupabaseConfigured()) {
    await cookies(); // keep the route dynamic
    redirect(`/auth?next=${encodeURIComponent(returnTo)}`);
  }
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser(supabase);
  if (user === null) redirect(`/auth?next=${encodeURIComponent(returnTo)}`);
  return { supabase, user };
}

/** For optional session UI (headers, invite page): null when signed out or accounts are off. */
export async function getOptionalSession(): Promise<{
  supabase: AppSupabaseClient;
  user: SessionUser;
} | null> {
  if (!isSupabaseConfigured()) {
    await cookies();
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser(supabase);
  return user ? { supabase, user } : null;
}
