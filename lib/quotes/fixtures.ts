import type { QuoteCandidate } from "./providers/types";
import type { VerificationInput, VerificationStatus } from "./verification";

/**
 * Phase 3 fixture set (MASTER_PLAN §11: ≥20 fixtures covering exact, paraphrased, disputed,
 * missing-locator and modern-edition cases). Every author, work and edition here is fictional, so
 * no fixture can be mistaken for a real citation or published. Never seed these into a workspace.
 */

export interface QuoteFixture {
  id: string;
  description: string;
  candidate: QuoteCandidate;
  verification?: VerificationInput;
  /** Applied after verification. */
  action?: "retire" | "revise" | "disable_source";
  expect: {
    /** Rejected when the quotation is created. */
    createError?: string;
    status?: VerificationStatus;
    eligible?: boolean;
    reasons?: string[];
    duplicateOf?: string;
    nearDuplicateOf?: string;
  };
}

const AT = "2026-12-01T00:00:00Z";
const EDITION = {
  title: "The Lamp and the Road (first edition)",
  publisher: "Harrow & Finch",
  year: 1874,
  translation: false,
  modernized: false,
};

function candidate(key: string, rawText: string, extra: Partial<QuoteCandidate> = {}): QuoteCandidate {
  return {
    externalKey: key,
    rawText,
    claimedAuthor: "Ada Penhallow",
    work: "The Lamp and the Road",
    edition: "Harrow & Finch, 1874",
    locator: "ch. 3, p. 41",
    sourceUrl: null,
    retrievedAt: AT,
    language: "en",
    topics: ["hope"],
    ...extra,
  };
}

function verified(excerpt: string, extra: Partial<VerificationInput> = {}): VerificationInput {
  return {
    outcome: "verified",
    excerpt,
    edition: EDITION,
    locator: "ch. 3, p. 41",
    authorConfirmed: true,
    reuseStatus: "cleared",
    derivativeRightsCleared: false,
    rationale: "Compared against a facsimile of the first edition.",
    ...extra,
  };
}

const LAMP = "A small lamp, kept faithfully, will outlast the brightest bonfire.";

export const QUOTE_FIXTURES: QuoteFixture[] = [
  {
    id: "exact-cleared",
    description: "Exact match, cleared reuse, full citation: the only kind eligible for automatic selection",
    candidate: candidate("fx-01", LAMP),
    verification: verified(LAMP),
    expect: { status: "verified_exact", eligible: true, reasons: [] },
  },
  {
    id: "exact-smart-punctuation",
    description: "Curly quotes and an em dash in the edition still match straight punctuation",
    candidate: candidate("fx-02", '"Patience is not waiting - it is keeping watch."'),
    verification: verified("“Patience is not waiting — it is keeping watch.”"),
    expect: { status: "verified_exact", eligible: true, reasons: [] },
  },
  {
    id: "exact-line-breaks",
    description: "Verse with line breaks: whitespace folds for comparison, display keeps the breaks",
    candidate: candidate(
      "fx-03",
      "The road is long, the night is cold;\nThe lamp is small, but bright and bold.",
    ),
    verification: verified("The road is long, the night is cold;\nThe lamp is small, but bright and bold."),
    expect: { status: "verified_exact", eligible: true, reasons: [] },
  },
  {
    id: "exact-accents-nfd",
    description: "Decomposed accents (NFD) match their composed form (NFC)",
    candidate: candidate("fx-04", "The résumé of a life is written in small kindnesses.", { language: "en" }),
    verification: verified("The résumé of a life is written in small kindnesses."),
    expect: { status: "verified_exact", eligible: true, reasons: [] },
  },
  {
    id: "exact-reuse-pending",
    description: "Exact words, but reuse permission is still pending",
    candidate: candidate("fx-05", "Courage is fear that has said its prayers."),
    verification: verified("Courage is fear that has said its prayers.", { reuseStatus: "pending" }),
    expect: { status: "verified_exact", eligible: false, reasons: ["reuse_pending"] },
  },
  {
    id: "exact-reuse-restricted",
    description: "Exact words from an edition whose reuse is restricted",
    candidate: candidate("fx-06", "Every dawn is a letter addressed to the hopeful."),
    verification: verified("Every dawn is a letter addressed to the hopeful.", { reuseStatus: "restricted" }),
    expect: { status: "verified_exact", eligible: false, reasons: ["reuse_restricted"] },
  },
  {
    id: "missing-locator",
    description: "No page or section could be found, so it stays unverified",
    candidate: candidate("fx-07", "The heart keeps its own almanac.", { locator: null }),
    verification: {
      outcome: "unverified",
      authorConfirmed: false,
      reuseStatus: "unknown",
      derivativeRightsCleared: false,
      rationale: "Searched the first edition index; passage not located.",
    },
    expect: {
      status: "unverified",
      eligible: false,
      reasons: [
        "status_unverified",
        "reuse_unknown",
        "missing_locator",
        "unknown_edition",
        "author_unconfirmed",
      ],
    },
  },
  {
    id: "unknown-edition",
    description: "Quoted from an unknown edition and never checked",
    candidate: candidate("fx-08", "Grief is love that has lost its address.", {
      edition: null,
      locator: null,
    }),
    expect: { eligible: false, reasons: ["unverified"] },
  },
  {
    id: "paraphrase",
    description: "Popular wording that only paraphrases the edition",
    candidate: candidate("fx-09", "Keep your little lamp lit and it will outlive any bonfire."),
    verification: verified(LAMP),
    expect: { status: "paraphrase", eligible: false, reasons: ["status_paraphrase"] },
  },
  {
    id: "edited-shortened",
    description: "The quotation drops the end of the sentence, so the wording is edited rather than exact",
    candidate: candidate("fx-10", "Be still, and let the morning find thee waiting at the gate of hope."),
    verification: verified("Be still, and let the morning find thee waiting at the gate of hope, O soul."),
    expect: { status: "verified_edited", eligible: false, reasons: ["status_verified_edited"] },
  },
  {
    id: "edited-ellipsis-omission",
    description: "An ellipsis marks an omission, so the wording is edited",
    candidate: candidate(
      "fx-11",
      "The pilgrim who stumbles... is still a pilgrim, and the road still runs home.",
    ),
    verification: verified(
      "The pilgrim who stumbles in the dark is still a pilgrim, and the road still runs home.",
    ),
    expect: { status: "verified_edited", eligible: false, reasons: ["status_verified_edited"] },
  },
  {
    id: "modern-edition",
    description: "Exact match to a modernized edition: needs its own rights review",
    candidate: candidate("fx-12", "Hope is a quiet guest that never asks to leave."),
    verification: verified("Hope is a quiet guest that never asks to leave.", {
      edition: {
        title: "The Lamp and the Road (modernized)",
        publisher: "Lantern Press",
        year: 2009,
        translation: false,
        modernized: true,
      },
    }),
    expect: { status: "verified_exact", eligible: false, reasons: ["derivative_rights_review"] },
  },
  {
    id: "translation",
    description: "Exact match to a contemporary translation: needs its own rights review",
    candidate: candidate("fx-13", "The light we share does not grow smaller.", { language: "en" }),
    verification: verified("The light we share does not grow smaller.", {
      edition: {
        title: "Sayings of Brother Ivo, tr. M. Dorn",
        translator: "M. Dorn",
        year: 1998,
        translation: true,
        modernized: false,
      },
    }),
    expect: { status: "verified_exact", eligible: false, reasons: ["derivative_rights_review"] },
  },
  {
    id: "translation-cleared",
    description: "Translation whose derivative rights were reviewed and cleared",
    candidate: candidate("fx-14", "A kindness given is never spent."),
    verification: verified("A kindness given is never spent.", {
      edition: {
        title: "Sayings of Brother Ivo, tr. M. Dorn",
        translator: "M. Dorn",
        year: 1998,
        translation: true,
        modernized: false,
      },
      derivativeRightsCleared: true,
    }),
    expect: { status: "verified_exact", eligible: true, reasons: [] },
  },
  {
    id: "misattributed",
    description: "Text exists, but under another author",
    candidate: candidate("fx-15", "The meek inherit the quiet hours.", { claimedAuthor: "Ada Penhallow" }),
    verification: {
      outcome: "misattributed",
      excerpt: "The meek inherit the quiet hours.",
      edition: { title: "Collected Essays of T. Wren", translation: false, modernized: false },
      locator: "p. 210",
      authorConfirmed: false,
      reuseStatus: "unknown",
      derivativeRightsCleared: false,
      rationale: "Found in T. Wren, not in Penhallow's works.",
    },
    expect: {
      status: "misattributed",
      eligible: false,
      reasons: ["status_misattributed", "reuse_unknown", "author_unconfirmed"],
    },
  },
  {
    id: "disputed",
    description: "Scholars dispute the attribution",
    candidate: candidate("fx-16", "Hope is a discipline, not a mood."),
    verification: {
      outcome: "disputed",
      edition: EDITION,
      locator: "appendix B",
      authorConfirmed: false,
      reuseStatus: "cleared",
      derivativeRightsCleared: false,
      rationale: "Appears only in a posthumous appendix of uncertain authorship.",
    },
    expect: { status: "disputed", eligible: false, reasons: ["status_disputed", "author_unconfirmed"] },
  },
  {
    id: "author-unconfirmed",
    description: "Exact words, but two authors share the name and identity is unconfirmed",
    candidate: candidate("fx-17", "Small faithfulness makes great harvests.", {
      claimedAuthor: "J. Penhallow",
    }),
    verification: verified("Small faithfulness makes great harvests.", { authorConfirmed: false }),
    expect: { status: "verified_exact", eligible: false, reasons: ["author_unconfirmed"] },
  },
  {
    id: "retired",
    description: "Verified, then retired by an editor",
    candidate: candidate("fx-18", "The lantern does not argue with the dark."),
    verification: verified("The lantern does not argue with the dark."),
    action: "retire",
    expect: { status: "verified_exact", eligible: false, reasons: ["retired"] },
  },
  {
    id: "superseded",
    description: "Verified, then revised: the old revision keeps its evidence but leaves selection",
    candidate: candidate("fx-19", "Mercy keeps an open door."),
    verification: verified("Mercy keeps an open door."),
    action: "revise",
    expect: { status: "verified_exact", eligible: false, reasons: ["superseded"] },
  },
  {
    id: "source-disabled",
    description: "Verified, but its source was disabled after a permission change",
    candidate: candidate("fx-20", "Rest is the seed of every good labour."),
    verification: verified("Rest is the seed of every good labour."),
    action: "disable_source",
    expect: { status: "verified_exact", eligible: false, reasons: ["source_disabled"] },
  },
  {
    id: "duplicate",
    description: "The same words as the first fixture with different punctuation and spacing",
    candidate: candidate("fx-21", "“A small lamp,  kept faithfully, will outlast the brightest bonfire.”"),
    expect: { eligible: false, reasons: ["unverified"], duplicateOf: "exact-cleared" },
  },
  {
    id: "near-duplicate",
    description: "One word differs from the first fixture: flagged for review at ≥0.90 similarity",
    candidate: candidate("fx-22", "A small lamp, kept faithfully, will outlast the brightest bonfires."),
    expect: { eligible: false, reasons: ["unverified"], nearDuplicateOf: "exact-cleared" },
  },
  {
    id: "overlong",
    description: "Over 2000 characters: rejected, never truncated",
    candidate: candidate("fx-23", "Hope ".repeat(401)),
    expect: { createError: "invalid_text" },
  },
  {
    id: "not-exact-claimed",
    description: "Editor marks it verified, but the excerpt differs: the comparison decides, not the editor",
    candidate: candidate("fx-24", "Light the next lamp, not the whole street."),
    verification: verified("Light the next lamp, and then the next, not the whole street at once."),
    expect: { status: "paraphrase", eligible: false, reasons: ["status_paraphrase"] },
  },
];

/** Raw provider output that must be rejected by candidate validation. */
export const INVALID_CANDIDATES: unknown[] = [
  { externalKey: "bad-1", claimedAuthor: "Nobody", retrievedAt: AT },
  { ...candidate("bad-2", "   "), rawText: "   " },
  { ...candidate("bad-3", "Fine text."), sourceUrl: "javascript:alert(1)" },
  { ...candidate("bad-4", "Fine text."), injected: "<script>" },
];
