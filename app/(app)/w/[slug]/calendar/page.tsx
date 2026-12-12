import type { Metadata } from "next";

import { LogoSymbol } from "@/components/brand/logo";
import { PublishingStatus } from "@/components/posters/publishing-status";
import { upcomingSlots } from "@/lib/calendar/slots";
import { workspacePublishing } from "@/lib/posters/dashboard";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage(props: PageProps<"/w/[slug]/calendar">) {
  const { supabase, membership } = await loadWorkspacePage((await props.params).slug);
  const publishing = await workspacePublishing(supabase, membership.id);
  const slots = upcomingSlots(publishing.schedules, new Date(), 14);
  const dateFormat = (timeZone: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" });

  return (
    <section aria-labelledby="calendar-title" className="grid gap-6">
      <div className="grid gap-2">
        <h2 id="calendar-title" className="text-section">
          Calendar
        </h2>
        <p className="max-w-[62ch] text-muted-foreground">
          Upcoming daily slots from this workspace&apos;s publishing policy, in each schedule&apos;s local
          time.
        </p>
        <PublishingStatus publishing={publishing} />
      </div>
      {slots.length === 0 ? (
        <div
          className="flex items-start gap-4 rounded-md border border-dashed border-border p-6"
          data-testid="calendar-empty"
        >
          <LogoSymbol size={32} />
          <p className="text-muted-foreground">
            No schedule yet. Schedules are created with the workspace profile and become editable when
            publishing connections arrive.
          </p>
        </div>
      ) : (
        <ol
          className="divide-y divide-border rounded-md border border-border bg-card"
          aria-label="Upcoming slots"
          data-testid="calendar-slots"
        >
          {slots.map((slot) => (
            <li
              key={slot.dueAt.toISOString()}
              className="flex flex-wrap items-center justify-between gap-2 p-4"
            >
              <span className="font-semibold">
                <time dateTime={slot.dueAt.toISOString()}>
                  {dateFormat(slot.timezone).format(slot.dueAt)} · {slot.localTime}
                </time>
              </span>
              <span className="text-support text-muted-foreground">
                {slot.timezone.replaceAll("_", " ")} ·{" "}
                {publishing.enabled ? "Awaiting draft" : "Not scheduled"}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
