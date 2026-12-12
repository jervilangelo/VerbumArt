import { describe, expect, it } from "vitest";

import { localToInstant, publishingPolicy, upcomingSlots, zoneOffsetMinutes } from "@/lib/calendar/slots";
import { posterListQuery, posterRequestInput } from "@/lib/posters/service";
import { attributionFrom } from "@/workers/posters/process";
import { focusCrop } from "@/workers/render/renderer";

describe("publishing slots", () => {
  const manila = [{ localTime: "07:00", timezone: "Asia/Manila", prepLeadMinutes: 120 }];

  it("converts Manila 07:00 to 23:00 UTC the previous day", () => {
    expect(localToInstant({ year: 2026, month: 12, day: 13 }, "07:00", "Asia/Manila").toISOString()).toBe(
      "2026-12-12T23:00:00.000Z",
    );
  });

  it("lists the next slots from now, skipping a slot already past", () => {
    const now = new Date("2026-12-12T23:30:00Z"); // 07:30 on the 13th in Manila
    const slots = upcomingSlots(manila, now, 3);
    expect(slots.map((s) => s.localDate)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16"]);
    expect(slots[0]?.localTime).toBe("07:00");
    expect(slots[0]?.prepAt.toISOString()).toBe("2026-12-13T21:00:00.000Z");
  });

  it("keeps local time across a DST change", () => {
    const ny = [{ localTime: "07:00", timezone: "America/New_York" }];
    const slots = upcomingSlots(ny, new Date("2026-03-07T00:00:00Z"), 3);
    expect(slots.map((s) => s.localTime)).toEqual(["07:00", "07:00", "07:00"]);
    expect(slots.map((s) => s.dueAt.toISOString())).toEqual([
      "2026-03-07T12:00:00.000Z",
      "2026-03-08T11:00:00.000Z",
      "2026-03-09T11:00:00.000Z",
    ]);
  });

  it("moves a time inside the spring-forward gap to a real instant", () => {
    const due = localToInstant({ year: 2026, month: 3, day: 8 }, "02:30", "America/New_York");
    expect(zoneOffsetMinutes(due, "America/New_York")).toBeLessThan(0);
    expect(Number.isNaN(due.getTime())).toBe(false);
  });

  it("reads policy defensively", () => {
    expect(publishingPolicy(null)).toEqual({ enabled: false, schedules: [] });
    expect(publishingPolicy({ publishing: { enabled: "yes" } })).toEqual({ enabled: false, schedules: [] });
    expect(publishingPolicy({ publishing: { enabled: false, schedules: manila } }).schedules).toHaveLength(1);
  });

  it("merges several schedules in instant order", () => {
    const slots = upcomingSlots(
      [...manila, { localTime: "19:00", timezone: "Asia/Manila" }],
      new Date("2026-12-12T00:00:00Z"),
      4,
    );
    expect(slots.map((s) => s.localTime)).toEqual(["19:00", "07:00", "19:00", "07:00"]);
  });
});

describe("crop focus", () => {
  it("crops the requested edge of a landscape or portrait image", () => {
    expect(focusCrop({ width: 1600, height: 1000 }, "center")).toEqual({ x: 300, y: 0, size: 1000 });
    expect(focusCrop({ width: 1600, height: 1000 }, "left")).toEqual({ x: 0, y: 0, size: 1000 });
    expect(focusCrop({ width: 1600, height: 1000 }, "right")).toEqual({ x: 600, y: 0, size: 1000 });
    expect(focusCrop({ width: 1000, height: 1600 }, "top")).toEqual({ x: 0, y: 0, size: 1000 });
    expect(focusCrop({ width: 1000, height: 1600 }, "bottom")).toEqual({ x: 0, y: 600, size: 1000 });
  });
});

describe("poster inputs", () => {
  it("builds the attribution from the citation", () => {
    expect(attributionFrom({ author: "John Bunyan", work: "The Pilgrim's Progress" }, "x")).toBe(
      "John Bunyan, The Pilgrim's Progress",
    );
    expect(attributionFrom({ author: " ", work: "" }, "Richard Sibbes")).toBe("Richard Sibbes");
  });

  it("validates render requests and list queries", () => {
    const ok = posterRequestInput.safeParse({
      matchId: crypto.randomUUID(),
      templateId: crypto.randomUUID(),
      requestKey: crypto.randomUUID(),
    });
    expect(ok.success && ok.data.focus).toBe("center");
    expect(posterRequestInput.safeParse({ matchId: "x", templateId: "y", requestKey: "z" }).success).toBe(
      false,
    );
    expect(
      posterRequestInput.safeParse({
        matchId: crypto.randomUUID(),
        templateId: crypto.randomUUID(),
        requestKey: crypto.randomUUID(),
        focus: "diagonal",
      }).success,
    ).toBe(false);
    expect(posterListQuery.parse({}).limit).toBe(12);
    expect(posterListQuery.safeParse({ limit: 51 }).success).toBe(false);
    expect(posterListQuery.safeParse({ status: "everything" }).success).toBe(false);
  });
});
