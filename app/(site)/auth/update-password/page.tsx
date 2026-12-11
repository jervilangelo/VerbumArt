import type { Metadata } from "next";

import { requirePageUser } from "@/lib/auth/session";

import { UpdatePasswordForm } from "../auth-forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function UpdatePasswordPage() {
  await requirePageUser("/auth/update-password");
  return (
    <section className="mx-auto w-full max-w-md px-6 py-16 md:py-24" aria-labelledby="update-title">
      <p className="text-eyebrow text-sienna">Account</p>
      <h1 id="update-title" className="mt-3 text-page-title">
        Choose a new password
      </h1>
      <p className="mt-3 text-muted-foreground">
        You are signed in from your reset link. Set a new password to finish.
      </p>
      <div className="mt-8">
        <UpdatePasswordForm />
      </div>
    </section>
  );
}
