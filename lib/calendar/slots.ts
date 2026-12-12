import { z } from "zod";

/**
 * Publishing slots from workspace policy (MASTER_PLAN §7 `publishing.schedules`). Pure and
 * time-zone aware: a local wall time is converted to an instant per date, so DST changes move the
 * UTC instant rather than the local time. Nonexistent local times (spring-forward gaps) shift
 * forward by the gap; repeated times (fall-back) take the first occurrence.
 */

export const scheduleSchema = z.object({
  localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  timezone: z.string().min(1).max(64),
  prepLeadMinutes: z.number().int().min(0).max(1440).optional(),
  graceMinutes: z.number().int().min(0).max(1440).optional(),
});

export const publishingPolicySchema = z.object({
  enabled: z.boolean().default(false),
  mode: z.string().max(40).optional(),
  schedules: z.array(scheduleSchema).max(24).default([]),
});

export type Schedule = z.infer<typeof scheduleSchema>;
export type PublishingPolicy = z.infer<typeof publishingPolicySchema>;

/** Reads `policy.publishing`; invalid or missing policy yields publishing off with no schedules. */
export function publishingPolicy(policy: unknown): PublishingPolicy {
  const raw =
    typeof policy === "object" && policy !== null
      ? (policy as Record<string, unknown>).publishing
      : undefined;
  const parsed = publishingPolicySchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { enabled: false, schedules: [] };
}

function zoneParts(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** Offset of `timeZone` from UTC at `instant`, in minutes. */
export function zoneOffsetMinutes(instant: Date, timeZone: string): number {
  const p = zoneParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

/** The instant at which the wall clock in `timeZone` reads the given local date and time. */
export function localToInstant(
  date: { year: number; month: number; day: number },
  time: string,
  timeZone: string,
): Date {
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(date.year, date.month - 1, date.day, hour, minute);
  // Two passes resolve the offset at the target instant, including across a DST change.
  const first = guess - zoneOffsetMinutes(new Date(guess), timeZone) * 60000;
  const second = guess - zoneOffsetMinutes(new Date(first), timeZone) * 60000;
  return new Date(Math.min(first, second));
}

export interface Slot {
  dueAt: Date;
  localDate: string;
  localTime: string;
  timezone: string;
  prepAt: Date;
}

/** The next `count` slots at or after `now` across all schedules, ordered by instant. */
export function upcomingSlots(schedules: readonly Schedule[], now: Date, count = 7): Slot[] {
  const slots: Slot[] = [];
  for (const schedule of schedules) {
    const today = zoneParts(now, schedule.timezone);
    for (let offset = 0; offset <= count; offset += 1) {
      const day = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
      const date = { year: day.getUTCFullYear(), month: day.getUTCMonth() + 1, day: day.getUTCDate() };
      const dueAt = localToInstant(date, schedule.localTime, schedule.timezone);
      if (dueAt.getTime() < now.getTime()) continue;
      const local = zoneParts(dueAt, schedule.timezone);
      slots.push({
        dueAt,
        localDate: `${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}`,
        localTime: `${String(local.hour).padStart(2, "0")}:${String(local.minute).padStart(2, "0")}`,
        timezone: schedule.timezone,
        prepAt: new Date(dueAt.getTime() - (schedule.prepLeadMinutes ?? 0) * 60000),
      });
    }
  }
  return slots.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime()).slice(0, count);
}
