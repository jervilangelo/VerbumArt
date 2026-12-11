import Link from "next/link";

import { signOutAction } from "@/app/(site)/auth/actions";
import { AccountMenu } from "@/components/account-menu";
import { Logo } from "@/components/brand/logo";
import { SkipLink } from "@/components/skip-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getOptionalSession } from "@/lib/auth/session";

/** Header for signed-in areas. Shows the account menu when a session exists. */
export async function AppHeader() {
  const session = await getOptionalSession();
  const user = session?.user ?? null;
  let displayName = "Account";
  if (session && user) {
    const { data } = await session.supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    displayName = data?.display_name ?? user.email ?? "Account";
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
      <SkipLink />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <Link href={user ? "/workspaces" : "/"} className="rounded-sm" aria-label="VerbumArt workspaces">
          <Logo height={28} alt="" priority />
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          {user ? (
            <AccountMenu displayName={displayName} email={user.email} signOut={signOutAction} />
          ) : (
            <Button asChild size="sm" variant="outline">
              <Link href="/auth">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
