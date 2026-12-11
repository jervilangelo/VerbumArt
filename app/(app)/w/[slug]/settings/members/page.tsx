import type { Metadata } from "next";

import { atLeast, canManageMember } from "@/lib/workspaces/roles";
import { listInvites, listMembers } from "@/lib/workspaces/service";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

import { InviteForm, InviteRow, MemberRow } from "./members-ui";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage(props: PageProps<"/w/[slug]/settings/members">) {
  const { supabase, user, membership } = await loadWorkspacePage((await props.params).slug);
  const isAdmin = atLeast(membership.role, "admin");
  const [members, invites] = await Promise.all([
    listMembers(supabase, membership.id),
    isAdmin ? listInvites(supabase, membership.id) : Promise.resolve([]),
  ]);
  const scope = { workspaceId: membership.id, slug: membership.slug };

  return (
    <div className="grid gap-12 md:grid-cols-12 md:gap-6">
      <section className="md:col-span-7" aria-labelledby="members-title">
        <h2 id="members-title" className="text-section">
          Members
        </h2>
        <p className="mt-1 text-muted-foreground">
          {isAdmin
            ? "Admins manage viewers and editors. Only owners manage admins and owners."
            : "People with access to this workspace."}
        </p>
        <ul className="mt-4 divide-y divide-border" aria-label="Members">
          {members.map((member) => (
            <MemberRow
              key={`${member.id}:${member.version}`}
              scope={scope}
              actorRole={membership.role}
              member={{
                id: member.id,
                displayName: member.displayName,
                role: member.role,
                canPublish: member.canPublish,
                version: member.version,
                isSelf: member.userId === user.id,
              }}
            />
          ))}
        </ul>
      </section>

      {isAdmin ? (
        <section
          className="grid content-start gap-8 md:col-span-4 md:col-start-9"
          aria-labelledby="invite-title"
        >
          <div className="rounded-md border border-border bg-card p-6">
            <h2 id="invite-title" className="text-section">
              Invite someone
            </h2>
            <p className="mt-1 mb-6 text-support text-muted-foreground">
              You get a link to send them yourself. VerbumArt does not email invitations yet.
            </p>
            <InviteForm scope={scope} actorRole={membership.role} />
          </div>
          <div>
            <h3 className="font-semibold">Invitations</h3>
            {invites.length === 0 ? (
              <p className="mt-2 text-support text-muted-foreground">No invitations yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border" aria-label="Invitations">
                {invites.map((invite) => (
                  <InviteRow
                    key={invite.id}
                    scope={scope}
                    invite={invite}
                    canRevoke={canManageMember(membership.role, invite.role)}
                  />
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
