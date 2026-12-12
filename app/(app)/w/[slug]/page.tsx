import { CalendarClock, Palette, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PublishingStatus } from "@/components/posters/publishing-status";
import { RunStatus } from "@/components/posters/run-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { workspaceSummary } from "@/lib/posters/dashboard";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, atLeast, hasPublishCapability } from "@/lib/workspaces/roles";
import { listBranding, listMembers } from "@/lib/workspaces/service";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

export async function generateMetadata(props: PageProps<"/w/[slug]">): Promise<Metadata> {
  const { membership } = await loadWorkspacePage((await props.params).slug);
  return { title: membership.name };
}

export default async function WorkspaceOverview(props: PageProps<"/w/[slug]">) {
  const { slug } = await props.params;
  const welcome = (await props.searchParams).welcome === "1";
  const { supabase, membership } = await loadWorkspacePage(slug);
  const [members, revisions, summary] = await Promise.all([
    listMembers(supabase, membership.id),
    listBranding(supabase, membership.id),
    workspaceSummary(supabase, membership.id),
  ]);
  const active = revisions.find((r) => r.id === membership.activeBrandingId);
  const base = `/w/${membership.slug}`;

  const cards = [
    {
      icon: Users,
      title: "Members",
      value: `${members.length} ${members.length === 1 ? "person" : "people"}`,
      body: atLeast(membership.role, "admin")
        ? "Invite editors and viewers, or change roles."
        : "See who works here.",
      href: `${base}/settings/members`,
    },
    {
      icon: Palette,
      title: "Poster branding",
      value: active ? `Revision ${active.revision} active` : "Not set",
      body: "Colours, fonts, logo and watermark used on this workspace's posters.",
      href: `${base}/settings/brand`,
    },
    {
      icon: CalendarClock,
      title: "Time zone",
      value: membership.timezone.replaceAll("_", " "),
      body: "Daily slots and schedules follow this zone.",
      href: `${base}/settings`,
    },
  ];

  return (
    <div className="grid gap-10">
      {welcome ? (
        <Alert variant="success" role="status">
          <AlertDescription>
            You joined {membership.name} as {ROLE_LABELS[membership.role].toLowerCase()}.
          </AlertDescription>
        </Alert>
      ) : null}

      <section aria-labelledby="overview-title">
        <h2 id="overview-title" className="sr-only">
          Overview
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {cards.map(({ icon: Icon, ...card }) => (
            <li key={card.title}>
              <Link
                href={card.href}
                className="block h-full rounded-md border border-border bg-card p-5 transition-colors hover:border-input"
              >
                <Icon aria-hidden className="size-5 text-sienna" strokeWidth={1.5} />
                <p className="mt-4 text-eyebrow text-muted-foreground">{card.title}</p>
                <p className="mt-1 font-serif text-xl leading-7 font-semibold">{card.value}</p>
                <p className="mt-2 text-support text-muted-foreground">{card.body}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="role-title" className="border-t border-border pt-8">
        <h2 id="role-title" className="text-section">
          Your access
        </h2>
        <p className="mt-2 max-w-[62ch] text-muted-foreground">
          You are {/^[aeiou]/i.test(membership.role) ? "an" : "a"}{" "}
          <span className="font-semibold text-foreground">{ROLE_LABELS[membership.role].toLowerCase()}</span>:{" "}
          {ROLE_DESCRIPTIONS[membership.role].toLowerCase()}{" "}
          {hasPublishCapability(membership.role, membership.canPublish)
            ? "You can also approve and publish posts once publishing is set up."
            : "Publishing decisions belong to publishers, admins and owners."}
        </p>
      </section>

      <section aria-labelledby="pipeline-title" className="grid gap-4 border-t border-border pt-8">
        <h2 id="pipeline-title" className="text-section">
          Pipeline
        </h2>
        <PublishingStatus publishing={summary.publishing} />
        <ul className="grid gap-4 sm:grid-cols-3" data-testid="pipeline-tiles">
          {[
            {
              title: "Next slot",
              value: summary.nextSlot
                ? `${new Intl.DateTimeFormat("en-GB", { timeZone: summary.nextSlot.timezone, weekday: "short", day: "numeric", month: "short" }).format(summary.nextSlot.dueAt)} · ${summary.nextSlot.localTime}`
                : "No schedule",
              href: `${base}/calendar`,
            },
            {
              title: "Needs review",
              value: String(summary.needsReview),
              href: `${base}/posters?status=review`,
            },
            { title: "Ready drafts", value: String(summary.readyDrafts), href: `${base}/queue` },
          ].map((tile) => (
            <li key={tile.title}>
              <Link
                href={tile.href}
                className="block h-full rounded-md border border-border bg-card p-5 transition-colors hover:border-input"
              >
                <p className="text-eyebrow text-muted-foreground">{tile.title}</p>
                <p className="mt-1 font-serif text-xl leading-7 font-semibold">{tile.value}</p>
              </Link>
            </li>
          ))}
        </ul>
        <h3 className="font-semibold">Recent renders</h3>
        <RunStatus
          workspaceId={membership.id}
          slug={membership.slug}
          initial={summary.recentRuns.map(({ id, state, createdAt, posterId, code }) => ({
            id,
            state,
            createdAt,
            posterId,
            code,
          }))}
        />
      </section>
    </div>
  );
}
