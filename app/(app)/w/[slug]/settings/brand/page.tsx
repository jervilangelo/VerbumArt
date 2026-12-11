import type { Metadata } from "next";

import { atLeast } from "@/lib/workspaces/roles";
import { listBranding, signedLogoUrl } from "@/lib/workspaces/service";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

import { BrandingForm, RevisionRow } from "./branding-ui";

export const metadata: Metadata = { title: "Branding" };

export default async function BrandingPage(props: PageProps<"/w/[slug]/settings/brand">) {
  const { supabase, membership } = await loadWorkspacePage((await props.params).slug);
  const revisions = await listBranding(supabase, membership.id);
  const active = revisions.find((r) => r.id === membership.activeBrandingId) ?? null;
  const logoUrl = active?.logoUploadId
    ? await signedLogoUrl(supabase, membership.id, active.logoUploadId)
    : null;
  const scope = { workspaceId: membership.id, slug: membership.slug };
  const canEdit = atLeast(membership.role, "editor");
  const canActivate = atLeast(membership.role, "admin");

  return (
    <div className="grid gap-12 md:grid-cols-12 md:gap-6">
      <section className="md:col-span-7" aria-labelledby="brand-title">
        <h2 id="brand-title" className="text-section">
          Poster branding
        </h2>
        <p className="mt-1 max-w-[62ch] text-muted-foreground">
          How this workspace&apos;s posters look. Every change is saved as a new revision; an admin chooses
          which revision is active. Earlier revisions stay available for posters that used them.
        </p>
        {active && logoUrl ? (
          <div className="mt-6 flex items-center gap-4">
            {/* Signed for five minutes and never stored. Logos are rasters, so next/image adds nothing here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoUrl}
              alt={`${membership.name} logo`}
              className="h-14 w-auto rounded-sm border border-border"
            />
            <p className="text-support text-muted-foreground">Logo in the active revision.</p>
          </div>
        ) : null}
        {canEdit ? (
          <div className="mt-8 rounded-md border border-border bg-card p-6">
            <h3 className="font-semibold">New revision</h3>
            <p className="mt-1 mb-6 text-support text-muted-foreground">Starts from the active revision.</p>
            <BrandingForm scope={scope} base={active} />
          </div>
        ) : (
          <p className="mt-6 text-support text-muted-foreground">
            Editors, admins and owners can create revisions.
          </p>
        )}
      </section>

      <section className="md:col-span-4 md:col-start-9" aria-labelledby="history-title">
        <h2 id="history-title" className="text-section">
          Revisions
        </h2>
        <ul className="mt-2 divide-y divide-border" aria-label="Branding revisions">
          {revisions.map((revision) => (
            <RevisionRow
              key={revision.id}
              scope={scope}
              revision={revision}
              active={revision.id === membership.activeBrandingId}
              canActivate={canActivate}
              policyVersion={membership.policyVersion}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
