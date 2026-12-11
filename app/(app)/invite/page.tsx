import type { Metadata } from "next";

import { getOptionalSession } from "@/lib/auth/session";

import { AcceptInvite } from "./accept-invite";

export const metadata: Metadata = { title: "Join a workspace", referrer: "no-referrer" };

export default async function InvitePage() {
  const user = (await getOptionalSession())?.user ?? null;
  return (
    <section className="mx-auto w-full max-w-lg px-6 py-16 md:py-24" aria-labelledby="invite-title">
      <p className="text-eyebrow text-sienna">Invitation</p>
      <h1 id="invite-title" className="mt-3 text-page-title">
        Join a workspace
      </h1>
      <div className="mt-8">
        <AcceptInvite signedIn={user !== null} email={user?.email ?? null} />
      </div>
    </section>
  );
}
