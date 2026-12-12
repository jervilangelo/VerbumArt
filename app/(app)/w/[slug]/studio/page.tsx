import type { Metadata } from "next";
import Link from "next/link";

import { LogoSymbol } from "@/components/brand/logo";
import { studioOptions } from "@/lib/posters/service";
import { atLeast } from "@/lib/workspaces/roles";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

import { StudioForm } from "./studio-form";

export const metadata: Metadata = { title: "Studio" };

export default async function StudioPage(props: PageProps<"/w/[slug]/studio">) {
  const { supabase, membership } = await loadWorkspacePage((await props.params).slug);
  const base = `/w/${membership.slug}`;
  const canEdit = atLeast(membership.role, "editor");
  const { quotes, templates } = canEdit
    ? await studioOptions(supabase, membership.id)
    : { quotes: [], templates: [] };

  return (
    <section aria-labelledby="studio-title" className="grid gap-6">
      <div>
        <h2 id="studio-title" className="text-section">
          Studio
        </h2>
        <p className="mt-1 max-w-[62ch] text-muted-foreground">
          Combine a verified quotation with rights-cleared artwork. Renders run in the worker and pass the
          quality gates before a poster can be reviewed.
        </p>
      </div>
      {!canEdit ? (
        <p
          className="rounded-md border border-border p-6 text-muted-foreground"
          data-testid="studio-readonly"
        >
          Viewers can browse{" "}
          <Link className="text-primary underline underline-offset-4" href={`${base}/posters`}>
            posters
          </Link>{" "}
          but cannot generate them.
        </p>
      ) : quotes.length === 0 || templates.length === 0 ? (
        <div
          className="flex items-start gap-4 rounded-md border border-dashed border-border p-6"
          data-testid="studio-empty"
        >
          <LogoSymbol size={32} />
          <p className="text-muted-foreground">
            {templates.length === 0
              ? "No enabled poster template. Ask an admin to enable one."
              : "No quotation is ready yet. Verify a quotation, then find artwork for it."}{" "}
            <Link className="text-primary underline underline-offset-4" href={`${base}/quotes`}>
              Go to quotations
            </Link>
          </p>
        </div>
      ) : (
        <StudioForm
          workspaceId={membership.id}
          slug={membership.slug}
          quotes={quotes}
          templates={templates}
        />
      )}
    </section>
  );
}
