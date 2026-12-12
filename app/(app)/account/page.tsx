import type { Metadata } from "next";
import Link from "next/link";

import { signOutAction, signOutEverywhereAction } from "@/app/(site)/auth/actions";
import { Button } from "@/components/ui/button";
import { requirePageUser } from "@/lib/auth/session";
import { getProfile } from "@/lib/workspaces/service";

import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const { supabase, user } = await requirePageUser("/account");
  const profile = await getProfile(supabase, user.id);

  return (
    <div className="mx-auto max-w-2xl px-6 py-12 md:py-16">
      <p className="text-eyebrow text-sienna">Account</p>
      <h1 className="mt-3 text-page-title">Your account</h1>
      <p className="mt-3 text-muted-foreground">
        Signed in as <span className="font-semibold text-foreground">{user.email}</span>.
      </p>

      <section className="mt-10 rounded-md border border-border bg-card p-6" aria-labelledby="profile-title">
        <h2 id="profile-title" className="text-section">
          Profile
        </h2>
        <div className="mt-6">
          <ProfileForm displayName={profile.displayName} locale={profile.locale} version={profile.version} />
        </div>
      </section>

      <section className="mt-6 rounded-md border border-border bg-card p-6" aria-labelledby="security-title">
        <h2 id="security-title" className="text-section">
          Sign-in
        </h2>
        <p className="mt-2 text-muted-foreground">
          Change your password with a reset link sent to your email address.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/auth?mode=reset">Change password</Link>
          </Button>
          <form action={signOutAction}>
            <Button type="submit" variant="ghost">
              Sign out
            </Button>
          </form>
        </div>
        <form action={signOutEverywhereAction} className="mt-6 grid gap-2">
          <p className="text-support text-muted-foreground">
            Lost a device or signed in somewhere shared? End every session of this account, including this
            one.
          </p>
          <div>
            <Button type="submit" variant="outline">
              Sign out everywhere
            </Button>
          </div>
        </form>
      </section>

      <section className="mt-6 rounded-md border border-border bg-card p-6" aria-labelledby="data-title">
        <h2 id="data-title" className="text-section">
          Your data
        </h2>
        <p className="mt-2 text-muted-foreground">
          Download your profile and workspace memberships as JSON. Workspace content stays with its workspace.
        </p>
        <div className="mt-6">
          <Button asChild variant="outline">
            <a href="/api/v1/me/export" download>
              Download my data
            </a>
          </Button>
        </div>
        <p className="mt-6 text-support text-muted-foreground">
          Account deletion needs the server-side worker broker and is not available yet. Ask a workspace owner
          to remove you from a workspace in the meantime.
        </p>
      </section>
    </div>
  );
}
