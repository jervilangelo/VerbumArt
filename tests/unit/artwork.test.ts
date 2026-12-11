import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { AiUnavailableError, disabledAiProvider, tryStructured, type AiProvider } from "@/lib/ai";
import { deterministicInterpretation, interpretQuote, interpretationSchema } from "@/lib/artwork/interpret";
import { AicProvider, normalizeAic } from "@/lib/artwork/providers/aic";
import { ClevelandProvider, normalizeCleveland } from "@/lib/artwork/providers/cleveland";
import {
  MIN_SOURCE_SIDE,
  RANKER_VERSION,
  THRESHOLDS,
  WEIGHTS,
  artworkKey,
  cropScore,
  rankArtwork,
  scoreArtwork,
} from "@/lib/artwork/rank";
import type { ArtworkRecord } from "@/lib/artwork/types";
import { ProviderError, fetchJson } from "@/lib/providers/http";

import { CALIBRATION } from "../fixtures/artwork/calibration";

type Snapshot = { items: { record: unknown }[]; negatives: { record: unknown }[] };
const aic = JSON.parse(readFileSync("lib/artwork/fixtures/aic.json", "utf8")) as Snapshot;
const cma = JSON.parse(readFileSync("lib/artwork/fixtures/cleveland.json", "utf8")) as Snapshot;

const records = new Map<string, ArtworkRecord>();
for (const item of [...aic.items, ...aic.negatives]) {
  const r = normalizeAic(item.record);
  if (r) records.set(artworkKey(r).replace("aic:", "aic:"), r);
}
for (const item of cma.items) {
  const r = normalizeCleveland(item.record);
  if (r) records.set(artworkKey(r).replace("cleveland:", "cma:"), r);
}
// A test-derived variant of a real CC0 record with copyright fields set.
const cc0Base = cma.items[0]!.record as Record<string, unknown>;
records.set(
  "cma:derived-copyrighted",
  normalizeCleveland({
    ...cc0Base,
    id: 999_999_999,
    share_license_status: "Copyrighted",
    copyright: "© Estate of the artist",
  })!,
);

const get = (key: string) => {
  const r = records.get(key);
  if (!r) throw new Error(`missing fixture ${key}`);
  return r;
};

describe("provider normalization", () => {
  it("normalizes every snapshot record", () => {
    expect(aic.items.every((i) => normalizeAic(i.record) !== null)).toBe(true);
    expect(cma.items.every((i) => normalizeCleveland(i.record) !== null)).toBe(true);
  });

  it("builds AIC IIIF URLs capped at the requested width", () => {
    const r = get("aic:64818");
    expect(r.image?.url).toMatch(
      /^https:\/\/www\.artic\.edu\/iiif\/2\/[0-9a-f-]{36}\/full\/1686,\/0\/default\.jpg$/,
    );
    expect(r.image?.width).toBe(1686);
    expect(r.rights).toMatchObject({ licenseCode: "public-domain", eligibility: "eligible" });
    expect(r.rights.credit).toContain("Art Institute of Chicago. Public domain.");
  });

  it("blocks non-public-domain AIC records", () => {
    expect(get("aic:14603").rights).toMatchObject({ eligibility: "blocked", reasons: ["not_public_domain"] });
  });

  it("assesses Cleveland CC0, image conflicts and copyrighted records", () => {
    expect(get("cma:118116").rights).toMatchObject({ licenseCode: "CC0-1.0", eligibility: "eligible" });
    expect(get("cma:derived-copyrighted").rights.eligibility).toBe("blocked");
    const conflict = normalizeCleveland({ ...cc0Base, image_copyright: "© Photo: someone" })!;
    expect(conflict.rights).toMatchObject({ eligibility: "review", reasons: ["image_rights_conflict"] });
  });

  it("rejects malformed records and foreign image hosts", () => {
    expect(normalizeAic({ id: "x" })).toBeNull();
    const foreign = normalizeCleveland({
      ...cc0Base,
      images: { print: { url: "https://evil.example/x.jpg", width: 3000, height: 3000 } },
    })!;
    expect(foreign.image).toBeNull();
    expect(foreign.rights.eligibility).toBe("blocked");
  });
});

describe("provider transport", () => {
  const ok = (body: unknown) => vi.fn<typeof fetch>().mockImplementation(async () => Response.json(body));

  it("searches AIC with a public-domain filter and validates the response", async () => {
    const fetchMock = ok({ data: aic.items.slice(0, 2).map((i) => i.record) });
    const results = await new AicProvider(fetchMock).search({ terms: ["wheat", "harvest"], count: 5 });
    expect(results).toHaveLength(2);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://api.artic.edu/api/v1/artworks/search");
    const body = JSON.parse(String(init?.body));
    expect(body.query.bool.must).toContainEqual({ term: { is_public_domain: true } });
    expect(body.limit).toBe(5);
    expect(init?.redirect).toBe("error");
  });

  it("searches Cleveland per term for CC0 works with images and merges results", async () => {
    const fetchMock = ok({ data: cma.items.slice(0, 1).map((i) => i.record) });
    const results = await new ClevelandProvider(fetchMock).search({
      terms: ["storm", "sea", "ship", "wave"],
      count: 30,
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const urls = fetchMock.mock.calls.map((c) => new URL(String(c[0])));
    expect(urls.map((u) => u.searchParams.get("q"))).toEqual(["storm", "sea", "ship"]);
    for (const url of urls) {
      expect(url.searchParams.get("cc0")).toBe("1");
      expect(url.searchParams.get("has_image")).toBe("1");
      expect(url.searchParams.get("limit")).toBe("8");
    }
    expect(results).toHaveLength(1);
  });

  it("maps 429 with Retry-After, 5xx, 403 and malformed responses", async () => {
    const status = (code: number, headers: Record<string, string> = {}) =>
      vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: code, headers }));
    await expect(
      new AicProvider(status(429, { "retry-after": "30" })).search({ terms: ["x"], count: 1 }),
    ).rejects.toMatchObject({
      kind: "rate_limited",
      retryAfterMs: 30_000,
    });
    await expect(new AicProvider(status(503)).search({ terms: ["x"], count: 1 })).rejects.toMatchObject({
      kind: "unavailable",
    });
    await expect(new AicProvider(status(403)).search({ terms: ["x"], count: 1 })).rejects.toMatchObject({
      kind: "forbidden",
    });
    await expect(new AicProvider(ok({ nope: 1 })).search({ terms: ["x"], count: 1 })).rejects.toBeInstanceOf(
      ProviderError,
    );
  });

  it("refuses hosts outside the allowlist, plain http and oversized bodies", async () => {
    await expect(
      fetchJson("https://evil.example/x", { allowedHosts: ["api.artic.edu"] }),
    ).rejects.toMatchObject({ kind: "forbidden" });
    await expect(
      fetchJson("http://api.artic.edu/x", { allowedHosts: ["api.artic.edu"] }),
    ).rejects.toMatchObject({ kind: "forbidden" });
    const big = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ x: "y".repeat(100) })));
    await expect(
      fetchJson("https://api.artic.edu/x", { allowedHosts: ["api.artic.edu"], maxBytes: 10, fetch: big }),
    ).rejects.toMatchObject({
      kind: "invalid_response",
    });
  });

  it("times out", async () => {
    const hang: typeof fetch = (_u, init) =>
      new Promise((_r, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    await expect(
      fetchJson("https://api.artic.edu/x", { allowedHosts: ["api.artic.edu"], timeoutMs: 20, fetch: hang }),
    ).rejects.toMatchObject({
      kind: "unavailable",
    });
  });

  it("returns nothing for empty searches without calling the network", async () => {
    const fetchMock = ok({ data: [] });
    expect(await new AicProvider(fetchMock).search({ terms: [" "], count: 5 })).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("interpretation", () => {
  it("derives themes, motifs, exclusions and at most four search terms", () => {
    const i = deterministicInterpretation(
      "A small lamp, kept faithfully, will outlast the brightest bonfire.",
      ["hope"],
    );
    expect(interpretationSchema.parse(i)).toEqual(i);
    expect(i.primaryTheme).toBe("light");
    expect(i.visualMetaphors).toContain("candles");
    expect(i.searchTerms.length).toBeLessThanOrEqual(4);
    expect(i.excludedInterpretations).toContain("battle");
  });

  it("is deterministic", () => {
    const text = "The storm that bends the mast will not sink a ship.";
    expect(deterministicInterpretation(text)).toEqual(deterministicInterpretation(text));
  });

  it("falls back to the lexicon when AI is unavailable or returns malformed output twice", async () => {
    const fallback = await interpretQuote(
      "Courage is fear that has said its prayers.",
      [],
      disabledAiProvider,
    );
    expect(fallback.source).toBe("lexicon@1");
    const malformed: AiProvider = {
      name: "fake",
      generateStructured: vi.fn().mockResolvedValue({ value: { nope: true }, usage: {} }),
    };
    expect((await interpretQuote("x", [], malformed)).source).toBe("lexicon@1");
    expect(malformed.generateStructured).toHaveBeenCalledTimes(2);
  });

  it("uses valid AI output when available", async () => {
    const value = deterministicInterpretation("Hope at dawn.");
    const provider: AiProvider = {
      name: "fake",
      generateStructured: vi.fn().mockResolvedValue({
        value,
        usage: {
          requests: 1,
          inputTokens: 1,
          outputTokens: 1,
          durationMs: 1,
          provider: "fake",
          model: null,
        },
      }),
    };
    const result = await tryStructured(
      provider,
      { id: "t", instructions: "", data: {} },
      interpretationSchema,
      {
        maxInputTokens: 1,
        maxOutputTokens: 1,
        timeoutMs: 1,
      },
    );
    expect(result.ok).toBe(true);
    await expect(
      disabledAiProvider.generateStructured({ id: "t", instructions: "", data: {} }, interpretationSchema, {
        maxInputTokens: 1,
        maxOutputTokens: 1,
        timeoutMs: 1,
      }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });
});

describe("ranker@1", () => {
  it("uses the §4 weights and thresholds", () => {
    expect(RANKER_VERSION).toBe("ranker@1");
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(THRESHOLDS).toEqual({ total: 78, semantic: 75, context: 70, crop: 65 });
    expect(MIN_SOURCE_SIDE).toBe(864);
  });

  it("scores crop feasibility without upscaling beyond 1.25×", () => {
    expect(cropScore({ url: "", width: 1686, height: 1686 }).score).toBe(100);
    expect(cropScore({ url: "", width: 1000, height: 800 }).reason).toBe("upscale_beyond_limit");
    expect(cropScore({ url: "", width: 3400, height: 231 }).score).toBe(0);
    expect(cropScore(null).reason).toBe("no_image");
  });

  it("never scores or passes rights-ineligible artwork", () => {
    const interpretation = deterministicInterpretation("A lamp in the night.");
    const { ranked, rejected } = rankArtwork(interpretation, [
      get("aic:14603"),
      get("cma:derived-copyrighted"),
    ]);
    expect(ranked).toEqual([]);
    expect(rejected.map((r) => r.reasons[0])).toEqual(["rights_blocked", "rights_blocked"]);
  });

  it("deduplicates the same object and flags metadata duplicates across results", () => {
    const interpretation = deterministicInterpretation("The storm at sea.");
    const storm = get("cma:106088");
    const copy = { ...get("aic:83583"), title: storm.title, artist: storm.artist };
    const { ranked, rejected } = rankArtwork(interpretation, [storm, storm, copy]);
    expect(ranked).toHaveLength(1);
    expect(rejected).toEqual([{ record: copy, reasons: ["possible_duplicate", "cleveland:106088"] }]);
  });

  it("blocks artwork used at the destination within the cooldown", () => {
    const interpretation = deterministicInterpretation(
      "Small faithfulness in the field makes great harvests.",
    );
    const wheat = get("aic:64818");
    const fresh = scoreArtwork(interpretation, wheat);
    const recent = scoreArtwork(interpretation, wheat, {
      lastUsedDaysAgo: new Map([[artworkKey(wheat), 3]]),
    });
    expect(recent.scores.recency).toBe(0);
    expect(recent.blockers).toContain("recently_used");
    expect(recent.pass).toBe(false);
    expect(fresh.scores.recency).toBe(100);
  });

  it("is deterministic with stable tie-breaks and returns the top three with rationale", () => {
    const interpretation = deterministicInterpretation(
      "Small faithfulness in the field makes great harvests.",
    );
    const pool = ["aic:64818", "cma:118116", "aic:267804", "aic:72183", "cma:173542"].map(get);
    const a = rankArtwork(interpretation, pool);
    const b = rankArtwork(interpretation, [...pool].reverse());
    expect(a.ranked.map((r) => artworkKey(r.record))).toEqual(b.ranked.map((r) => artworkKey(r.record)));
    expect(a.top).toHaveLength(3);
    for (const r of a.ranked) {
      expect(r.rationale.mismatch.length).toBeGreaterThan(0);
      for (const v of Object.values(r.scores)) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it("handles an empty candidate list", () => {
    expect(rankArtwork(deterministicInterpretation("Hope."), [])).toEqual({
      ranked: [],
      top: [],
      rejected: [],
    });
  });
});

describe("calibration (provisional labels)", () => {
  const results = CALIBRATION.map((pair) => {
    const record = get(pair.artwork);
    const interpretation = deterministicInterpretation(pair.quote, pair.topics);
    const { ranked } = rankArtwork(interpretation, [record], { prefer: ["paintings", "landscapes"] });
    const predicted = ranked[0]?.pass ? "accept" : "reject";
    return { ...pair, predicted, scores: ranked[0]?.scores ?? null };
  });
  const agreement = results.filter((r) => r.predicted === r.label).length / results.length;

  it("has at least 30 pairs including misleading and rights-failure pairs", () => {
    expect(CALIBRATION.length).toBeGreaterThanOrEqual(30);
    expect(CALIBRATION.filter((p) => p.why.startsWith("Misleading")).length).toBeGreaterThanOrEqual(4);
    expect(CALIBRATION.filter((p) => p.why.startsWith("Rights")).length).toBeGreaterThanOrEqual(2);
  });

  it("admits zero rights failures (hard requirement)", () => {
    const falsePasses = results.filter((r) => r.why.startsWith("Rights") && r.predicted === "accept");
    expect(falsePasses).toEqual([]);
  });

  it("never accepts a deliberately misleading pair", () => {
    expect(results.filter((r) => r.why.startsWith("Misleading") && r.predicted === "accept")).toEqual([]);
  });

  it("reports agreement with the provisional labels", () => {
    const disagreements = results
      .filter((r) => r.predicted !== r.label)
      .map((r) => `${r.artwork} ${r.label}→${r.predicted} ${JSON.stringify(r.scores)}`);
    console.warn(
      `calibration agreement ${(agreement * 100).toFixed(1)}% (${results.length} pairs)\n${disagreements.join("\n")}`,
    );
    expect(agreement).toBeGreaterThanOrEqual(0); // reported, not asserted, until labels are reviewed
  });
});
