import { describe, expect, it } from "vitest";

import { blockReasons, type EligibilityInput } from "@/lib/quotes/eligibility";
import { INVALID_CANDIDATES, QUOTE_FIXTURES } from "@/lib/quotes/fixtures";
import {
  NEAR_DUPLICATE_THRESHOLD,
  authorKey,
  fingerprint,
  fingerprintText,
  tokenSimilarity,
} from "@/lib/quotes/normalize";
import { discoverFromSource, runDiscovery, type SourceAccess } from "@/lib/quotes/providers/discovery";
import { FixtureQuoteProvider } from "@/lib/quotes/providers/fixture";
import { ProviderError, parseRetryAfter, quoteCandidateSchema } from "@/lib/quotes/providers/types";
import { buildVerification, compareTexts, verificationInput } from "@/lib/quotes/verification";

describe("fingerprinting", () => {
  it("folds typography, whitespace, case and surrounding quotes, and nothing else", () => {
    expect(fingerprintText("“Hope is the thing—with feathers…”")).toBe("hope is the thing-with feathers...");
    expect(fingerprintText("Café  au\nlait")).toBe("café au lait");
    expect(fingerprintText("Hope!")).not.toBe(fingerprintText("Hope?"));
  });

  it("is repeatable and idempotent", () => {
    for (const fixture of QUOTE_FIXTURES) {
      const once = fingerprintText(fixture.candidate.rawText);
      expect(fingerprintText(once)).toBe(once);
      expect(fingerprint(fixture.candidate.rawText)).toBe(fingerprint(fixture.candidate.rawText));
    }
  });

  it("produces SHA-256 hex", () => {
    expect(fingerprint("abc")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("normalizes author keys without merging different names", () => {
    expect(authorKey(" J.  C. Ryle ")).toBe("j c ryle");
    expect(authorKey("Ada Penhallow")).not.toBe(authorKey("J. Penhallow"));
  });

  it("scores token similarity with the §4.2 threshold", () => {
    expect(tokenSimilarity("a b c", "a b c")).toBe(1);
    expect(tokenSimilarity("a b c d e f g h i j", "a b c d e f g h i k")).toBe(NEAR_DUPLICATE_THRESHOLD);
    expect(tokenSimilarity("one two", "three four")).toBe(0);
  });
});

describe("comparison", () => {
  it.each([
    ["Same words.", "“Same words.”", "exact"],
    [
      "The pilgrim who stumbles... is still a pilgrim, and the road still runs home.",
      "The pilgrim who stumbles in the dark is still a pilgrim, and the road still runs home.",
      "edited",
    ],
    [
      "Keep your lamp lit.",
      "A small lamp, kept faithfully, will outlast the brightest bonfire.",
      "paraphrase",
    ],
  ])("%j vs %j is %s", (quote, excerpt, result) => {
    expect(compareTexts(quote, excerpt).result).toBe(result);
  });
});

const byId = new Map(QUOTE_FIXTURES.map((f) => [f.id, f]));

describe("fixture set", () => {
  it("has at least 20 fixtures covering every §11 category", () => {
    expect(QUOTE_FIXTURES.length).toBeGreaterThanOrEqual(20);
    const statuses = new Set(QUOTE_FIXTURES.map((f) => f.expect.status).filter(Boolean));
    for (const status of [
      "verified_exact",
      "verified_edited",
      "paraphrase",
      "unverified",
      "misattributed",
      "disputed",
    ]) {
      expect(statuses, status).toContain(status);
    }
    for (const id of [
      "missing-locator",
      "modern-edition",
      "translation",
      "duplicate",
      "near-duplicate",
      "overlong",
    ]) {
      expect(byId.has(id), id).toBe(true);
    }
  });

  it.each(QUOTE_FIXTURES.filter((f) => f.verification))(
    "%s: comparison yields the expected status",
    (fixture) => {
      const record = buildVerification(
        {
          rawText: fixture.candidate.rawText,
          claimedAuthor: fixture.candidate.claimedAuthor,
          work: fixture.candidate.work,
        },
        verificationInput.parse(fixture.verification),
      );
      expect(record.status).toBe(fixture.expect.status);
      if (record.status === "verified_exact") {
        expect(fingerprint(record.displayText!)).toBe(fingerprint(fixture.candidate.rawText));
      }
    },
  );

  it.each(QUOTE_FIXTURES.filter((f) => f.expect.reasons))("%s: eligibility and block reasons", (fixture) => {
    const record = fixture.verification
      ? buildVerification(
          {
            rawText: fixture.candidate.rawText,
            claimedAuthor: fixture.candidate.claimedAuthor,
            work: fixture.candidate.work,
          },
          verificationInput.parse(fixture.verification),
        )
      : null;
    const input: EligibilityInput = {
      retired: fixture.action === "retire" || fixture.action === "revise",
      retiredReason:
        fixture.action === "revise" ? "superseded" : fixture.action === "retire" ? "editorial" : null,
      superseded: fixture.action === "revise",
      sourceEnabled: fixture.action !== "disable_source",
      verification: record && {
        status: record.status,
        reuseStatus: record.reuseStatus,
        citation: record.citation as NonNullable<EligibilityInput["verification"]>["citation"],
      },
    };
    const reasons = blockReasons(input);
    expect(reasons).toEqual(fixture.expect.reasons);
    expect(reasons.length === 0).toBe(fixture.expect.eligible);
  });

  it("only exact, cleared, fully cited fixtures are eligible", () => {
    const eligible = QUOTE_FIXTURES.filter((f) => f.expect.eligible).map((f) => f.expect.status);
    expect(eligible.every((status) => status === "verified_exact")).toBe(true);
  });

  it("detects the duplicate and near-duplicate fixtures", () => {
    const original = byId.get("exact-cleared")!.candidate.rawText;
    expect(fingerprint(byId.get("duplicate")!.candidate.rawText)).toBe(fingerprint(original));
    const near = byId.get("near-duplicate")!.candidate.rawText;
    expect(fingerprint(near)).not.toBe(fingerprint(original));
    expect(tokenSimilarity(near, original)).toBeGreaterThanOrEqual(NEAR_DUPLICATE_THRESHOLD);
  });
});

describe("verification input", () => {
  it("requires excerpt, edition and locator for a verified outcome", () => {
    const result = verificationInput.safeParse({
      outcome: "verified",
      reuseStatus: "cleared",
      rationale: "checked",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join("."))).toEqual(["excerpt", "edition", "locator"]);
  });

  it("requires a rationale", () => {
    expect(
      verificationInput.safeParse({ outcome: "unverified", reuseStatus: "unknown", rationale: " " }).success,
    ).toBe(false);
  });
});

describe("candidate validation (untrusted provider output)", () => {
  it("accepts every well-formed fixture candidate", () => {
    for (const fixture of QUOTE_FIXTURES.filter((f) => f.id !== "overlong")) {
      expect(quoteCandidateSchema.safeParse(fixture.candidate).success, fixture.id).toBe(true);
    }
  });

  it("rejects missing text, blank text, unsafe URLs, unknown keys and overlong text", () => {
    for (const raw of [...INVALID_CANDIDATES, byId.get("overlong")!.candidate]) {
      expect(quoteCandidateSchema.safeParse(raw).success).toBe(false);
    }
  });
});

describe("discovery runner", () => {
  const permitted: SourceAccess = {
    id: "s1",
    enabled: true,
    accessMode: "api",
    permissions: { automatedAccess: "granted" },
  };
  const candidates = QUOTE_FIXTURES.filter((f) => f.id !== "overlong").map((f) => f.candidate);
  const query = { topics: [], count: 5, cursor: null };

  it("refuses automated access without recorded permission (§4.1)", async () => {
    const provider = new FixtureQuoteProvider(candidates);
    await expect(
      discoverFromSource({ ...permitted, accessMode: "manual" }, provider, query),
    ).resolves.toMatchObject({ status: "skip", code: "access_not_permitted" });
    await expect(
      discoverFromSource({ ...permitted, permissions: { automatedAccess: "unknown" } }, provider, query),
    ).resolves.toMatchObject({ status: "skip", code: "access_not_permitted" });
    await expect(
      discoverFromSource({ ...permitted, enabled: false }, provider, query),
    ).resolves.toMatchObject({
      status: "skip",
      code: "source_disabled",
    });
  });

  it("pages with an opaque cursor and caps the count at 24", async () => {
    const provider = new FixtureQuoteProvider(candidates);
    const first = await discoverFromSource(permitted, provider, query);
    expect(first).toMatchObject({ status: "ok", rejected: 0 });
    if (first.status !== "ok") throw new Error();
    expect(first.candidates).toHaveLength(5);
    const second = await discoverFromSource(permitted, provider, { ...query, cursor: first.nextCursor });
    if (second.status !== "ok") throw new Error();
    expect(second.candidates[0]?.externalKey).toBe(candidates[5]?.externalKey);

    const big = await discoverFromSource(permitted, provider, { ...query, count: 500 });
    if (big.status !== "ok") throw new Error();
    expect(big.candidates.length).toBeLessThanOrEqual(24);
  });

  it("drops invalid candidates and counts them", async () => {
    const provider = new FixtureQuoteProvider([candidates[0], ...INVALID_CANDIDATES]);
    const result = await discoverFromSource(permitted, provider, { ...query, count: 10 });
    expect(result).toMatchObject({ status: "ok", rejected: INVALID_CANDIDATES.length });
  });

  it("reports 429 as retryable with the provider's Retry-After", async () => {
    const provider = new FixtureQuoteProvider(candidates, { fail: "rate_limited", retryAfterMs: 120_000 });
    await expect(discoverFromSource(permitted, provider, query)).resolves.toEqual({
      sourceId: "s1",
      status: "retry",
      code: "rate_limited",
      retryAfterMs: 120_000,
    });
  });

  it("times out a hanging provider", async () => {
    const provider = new FixtureQuoteProvider(candidates, { fail: "hang" });
    await expect(discoverFromSource(permitted, provider, query, { timeoutMs: 30 })).resolves.toMatchObject({
      status: "retry",
      code: "timeout",
    });
  });

  it("isolates a partial outage: healthy sources still return candidates", async () => {
    const results = await runDiscovery(
      [
        { source: permitted, provider: new FixtureQuoteProvider(candidates) },
        {
          source: { ...permitted, id: "s2" },
          provider: new FixtureQuoteProvider(candidates, { fail: "unavailable" }),
        },
        {
          source: { ...permitted, id: "s3" },
          provider: { adapter: "broken", discover: async () => ({ nope: true }) as never },
        },
        {
          source: { ...permitted, id: "s4" },
          provider: {
            adapter: "forbidden",
            discover: async () => {
              throw new ProviderError("forbidden", "403");
            },
          },
        },
      ],
      query,
    );
    expect(results.map((r) => `${r.sourceId}:${r.status}:${r.code}`)).toEqual([
      "s1:ok:discovered",
      "s2:retry:unavailable",
      "s3:fail:invalid_response",
      "s4:fail:forbidden",
    ]);
  });

  it("parses Retry-After seconds and dates, capped at an hour", () => {
    expect(parseRetryAfter("30")).toBe(30_000);
    expect(parseRetryAfter("99999")).toBe(3_600_000);
    expect(parseRetryAfter(new Date(Date.UTC(2026, 0, 1, 0, 1)).toUTCString(), Date.UTC(2026, 0, 1))).toBe(
      60_000,
    );
    expect(parseRetryAfter("soon")).toBeUndefined();
    expect(parseRetryAfter(null)).toBeUndefined();
  });
});
