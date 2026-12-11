import type { Metadata } from "next";

import { atLeast } from "@/lib/workspaces/roles";
import { loadWorkspacePage, timeZones } from "@/lib/workspaces/page-data";

import { DeleteWorkspaceForm, GeneralSettingsForm } from "./settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function WorkspaceSettingsPage(props: PageProps<"/w/[slug]/settings">) {
  const { membership } = await loadWorkspacePage((await props.params).slug);
  const scope = { workspaceId: membership.id, slug: membership.slug };

  return (
    <div className="grid gap-12">
      <section aria-labelledby="general-title">
        <h2 id="general-title" className="text-section">
          General
        </h2>
        <p className="mt-1 mb-6 text-muted-foreground">
          The workspace name and the time zone its schedules use.
        </p>
        <GeneralSettingsForm
          scope={scope}
          name={membership.name}
          timezone={membership.timezone}
          version={membership.version}
          timeZones={timeZones(membership.timezone)}
          canEdit={atLeast(membership.role, "admin")}
        />
      </section>

      {membership.role === "owner" ? (
        <section aria-labelledby="danger-title" className="rounded-md border border-destructive/60 p-6">
          <h2 id="danger-title" className="text-section text-destructive">
            Delete workspace
          </h2>
          <p className="mt-1 mb-6 max-w-[62ch] text-muted-foreground">
            The workspace disappears for every member immediately and pending invitations stop working. Data
            is kept for 30 days before it is purged. This needs a sign-in from the last ten minutes.
          </p>
          <DeleteWorkspaceForm scope={scope} />
        </section>
      ) : null}
    </div>
  );
}
