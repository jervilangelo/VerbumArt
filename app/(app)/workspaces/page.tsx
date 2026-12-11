import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { LogoSymbol } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { requirePageUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/workspaces/roles";
import { listMemberships } from "@/lib/workspaces/service";
import { timeZones } from "@/lib/workspaces/page-data";

import { CreateWorkspaceForm } from "./create-workspace-form";

export const metadata: Metadata = { title: "Workspaces" };

export default async function WorkspacesPage() {
  const { supabase, user } = await requirePageUser("/workspaces");
  const memberships = await listMemberships(supabase, user.id);

  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-6 py-12 md:grid-cols-12 md:gap-6 md:py-16">
      <section className="md:col-span-7" aria-labelledby="workspaces-title">
        <p className="text-eyebrow text-sienna">Workspaces</p>
        <h1 id="workspaces-title" className="mt-3 text-page-title">
          Your workspaces
        </h1>
        <p className="mt-3 max-w-[56ch] text-muted-foreground">
          A workspace holds one publication&apos;s sources, branding, schedule and team. Choose one to
          continue.
        </p>

        {memberships.length === 0 ? (
          <div
            className="mt-8 flex items-start gap-4 rounded-md border border-dashed border-border p-6"
            data-testid="workspaces-empty"
          >
            <LogoSymbol size={32} />
            <div>
              <h2 className="font-semibold">No workspaces yet</h2>
              <p className="mt-1 text-muted-foreground">
                Create one for your page, or open an invitation link a colleague sent you.
              </p>
            </div>
          </div>
        ) : (
          <ul className="mt-8 grid gap-3" aria-label="Your workspaces">
            {memberships.map((workspace) => (
              <li key={workspace.id}>
                <Link
                  href={`/w/${workspace.slug}`}
                  className="group flex items-center justify-between gap-4 rounded-md border border-border bg-card p-5 transition-colors hover:border-input"
                >
                  <div className="min-w-0">
                    <p className="truncate font-serif text-xl leading-7 font-semibold">{workspace.name}</p>
                    <p className="mt-1 text-support text-muted-foreground">
                      /w/{workspace.slug} · {workspace.timezone.replaceAll("_", " ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <Badge variant={workspace.role === "viewer" ? "outline" : "verified"}>
                      {ROLE_LABELS[workspace.role]}
                    </Badge>
                    <ArrowRight
                      aria-hidden
                      className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="md:col-span-4 md:col-start-9" aria-labelledby="create-title">
        <div className="rounded-md border border-border bg-card p-6">
          <h2 id="create-title" className="text-section">
            New workspace
          </h2>
          <p className="mt-1 mb-6 text-support text-muted-foreground">You will be its owner.</p>
          <CreateWorkspaceForm timeZones={timeZones()} defaultZone="Asia/Manila" />
        </div>
      </section>
    </div>
  );
}
