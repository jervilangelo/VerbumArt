import type { QuoteInterpretation } from "./interpret";
import type { ArtworkRecord } from "./types";

/**
 * Artwork ranking (MASTER_PLAN §4), rubric version ranker@1. Deterministic: the same inputs always
 * produce the same scores and order. Semantic and context scores use the interpretation's motifs
 * against museum vocabulary; a model-based scorer can replace them behind the same output shape.
 */
export const RANKER_VERSION = "ranker@1";

export const WEIGHTS = { semantic: 0.45, context: 0.2, crop: 0.2, quality: 0.1, recency: 0.05 } as const;
export const THRESHOLDS = { total: 78, semantic: 75, context: 70, crop: 65 } as const;
/** Pilot posters are 1080 × 1080 and sources may be upscaled at most 1.25× (§4 render gates). */
export const POSTER_SIDE = 1080;
export const MAX_UPSCALE = 1.25;
export const MIN_SOURCE_SIDE = Math.ceil(POSTER_SIDE / MAX_UPSCALE);

const PICTORIAL = [
  "painting",
  "oil painting",
  "oil on canvas",
  "drawing",
  "watercolor",
  "print",
  "woodblock print",
  "engraving",
  "pastel",
];
const OBJECTS = [
  "furniture",
  "furnishings",
  "furniture accessory",
  "ceramics",
  "vessel",
  "metalwork",
  "sculpture",
  "funerary object",
  "textile",
  "model",
  "clock",
  "coins",
  "arms",
];
const TONE_MOTIFS: Record<string, string[]> = {
  hopeful: ["light", "sky", "sunrise", "morning", "horizon", "candle"],
  contemplative: ["praying", "interior", "devotion", "snow", "winter", "evening"],
  solemn: ["storm", "night", "sea", "clouds", "wave"],
  peaceful: ["pond", "water", "sleep", "evening", "landscape", "garden"],
  earnest: ["road", "farm", "work", "landscape", "rural life", "field"],
  joyful: ["flower", "garden", "spring", "music"],
};

export interface Scores {
  semantic: number;
  context: number;
  crop: number;
  quality: number;
  recency: number;
  total: number;
}

export interface RankedArtwork {
  record: ArtworkRecord;
  scores: Scores;
  pass: boolean;
  /** Threshold or policy failures; empty when pass. */
  blockers: string[];
  rationale: { motif: string | null; mismatch: string };
  /** Centered square crop in the delivered image's pixels. */
  crop: { x: number; y: number; size: number } | null;
  matchedMotifs: string[];
}

export interface RejectedArtwork {
  record: ArtworkRecord;
  reasons: string[];
}

export interface RankingOptions {
  /** Workspace preferences, e.g. ["paintings", "landscapes"] (§7 artwork.prefer). */
  prefer?: string[];
  /** Days since each artwork (provider:externalId) was last used at this destination. */
  lastUsedDaysAgo?: ReadonlyMap<string, number>;
  cooldownDays?: number;
}

/** Lowercase word stems with simple plural folding, so "candles" matches "candle". */
export function stems(text: string): Set<string> {
  const out = new Set<string>();
  for (const word of text.toLowerCase().match(/[\p{L}]+/gu) ?? []) {
    out.add(word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);
  }
  return out;
}

function phraseIn(phrase: string, vocabulary: Set<string>): boolean {
  const words = [...stems(phrase)];
  return words.length > 0 && words.every((w) => vocabulary.has(w));
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function artworkKey(record: Pick<ArtworkRecord, "provider" | "externalId">): string {
  return `${record.provider}:${record.externalId}`;
}

function metadataKey(record: ArtworkRecord): string {
  return `${[...stems(record.title)].sort().join(" ")}|${[...stems(record.artist ?? "")].sort().join(" ")}`;
}

export function cropScore(image: ArtworkRecord["image"]): { score: number; reason: string | null } {
  if (!image) return { score: 0, reason: "no_image" };
  const side = Math.min(image.width, image.height);
  if (side < MIN_SOURCE_SIDE) return { score: 0, reason: "upscale_beyond_limit" };
  const aspect = Math.max(image.width, image.height) / side;
  if (aspect <= 1.25) return { score: 100, reason: null };
  if (aspect <= 1.5) return { score: 85, reason: null };
  if (aspect <= 2) return { score: 65, reason: "wide_crop" };
  if (aspect <= 3) return { score: 35, reason: "extreme_aspect" };
  return { score: 10, reason: "extreme_aspect" };
}

function qualityScore(image: ArtworkRecord["image"]): number {
  if (!image) return 0;
  const side = Math.min(image.width, image.height);
  if (side >= 1600) return 100;
  if (side >= POSTER_SIDE) return 85;
  if (side >= MIN_SOURCE_SIDE) return 65;
  return 20;
}

export function scoreArtwork(
  interpretation: QuoteInterpretation,
  record: ArtworkRecord,
  options: RankingOptions = {},
): RankedArtwork {
  const titleStems = stems(record.title);
  const vocabulary = new Set([
    ...titleStems,
    ...stems(record.keywords.join(" ")),
    ...stems(record.altText ?? ""),
    ...stems(record.classification ?? ""),
  ]);
  const keywordText = record.keywords.join(" | ");

  const motifs = [
    ...new Set(
      [...interpretation.visualMetaphors, ...interpretation.searchTerms].map((m) => m.toLowerCase()),
    ),
  ];
  const matched = motifs.filter((m) => phraseIn(m, vocabulary));
  const inTitle = matched.find((m) => phraseIn(m, titleStems)) ?? null;
  const excluded = interpretation.excludedInterpretations.filter((e) => phraseIn(e, vocabulary));

  let semantic = matched.length === 0 ? 10 : 50 + 15 * (matched.length - 1) + (inTitle ? 15 : 0);
  if (excluded.length > 0) semantic = Math.min(semantic, 15);

  // Object detection uses the classification only: keywords can include department names such as
  // "Painting and Sculpture" that say nothing about this work.
  const classification = (record.classification ?? "").toLowerCase();
  const isObject = OBJECTS.some((o) => classification.includes(o));
  const isPictorial = PICTORIAL.some((p) => `${classification} ${keywordText}`.toLowerCase().includes(p));
  const prefers = (options.prefer ?? []).some((p) => phraseIn(p, vocabulary));
  const toneHit = (TONE_MOTIFS[interpretation.tone] ?? []).some((m) => phraseIn(m, vocabulary));
  let context = 60 + (isPictorial ? 10 : 0) + (prefers ? 10 : 0) + (toneHit ? 10 : 0);
  if (isObject) context -= 40;
  if (excluded.length > 0) context -= 50;

  const crop = cropScore(record.image);
  const quality = qualityScore(record.image);
  const daysAgo = options.lastUsedDaysAgo?.get(artworkKey(record));
  const cooldown = options.cooldownDays ?? 30;
  const recentlyUsed = daysAgo !== undefined && daysAgo < cooldown;
  const recency = recentlyUsed ? 0 : 100;

  const scores: Scores = {
    semantic: clamp(semantic),
    context: clamp(context),
    crop: clamp(crop.score),
    quality: clamp(quality),
    recency,
    total: 0,
  };
  scores.total = clamp(
    scores.semantic * WEIGHTS.semantic +
      scores.context * WEIGHTS.context +
      scores.crop * WEIGHTS.crop +
      scores.quality * WEIGHTS.quality +
      scores.recency * WEIGHTS.recency,
  );

  const blockers: string[] = [];
  if (scores.total < THRESHOLDS.total) blockers.push("total_below_threshold");
  if (scores.semantic < THRESHOLDS.semantic) blockers.push("semantic_below_threshold");
  if (scores.context < THRESHOLDS.context) blockers.push("context_below_threshold");
  if (scores.crop < THRESHOLDS.crop) blockers.push("crop_below_threshold");
  if (recentlyUsed) blockers.push("recently_used");
  if (excluded.length > 0) blockers.push("excluded_interpretation");

  const mismatch = excluded.length
    ? `Shows ${excluded[0]}, which the quotation excludes.`
    : crop.reason === "upscale_beyond_limit"
      ? "The image is too small for a 1080 px poster without upscaling beyond 1.25×."
      : crop.reason === "extreme_aspect" || crop.reason === "wide_crop"
        ? "A square crop would lose much of the composition."
        : isObject
          ? "An object rather than a picture; it may read poorly behind text."
          : matched.length <= 1
            ? "Only one motif connects it to the quotation."
            : "No significant mismatch noted.";

  const image = record.image;
  const side = image ? Math.min(image.width, image.height) : 0;
  return {
    record,
    scores,
    pass: blockers.length === 0,
    blockers,
    rationale: {
      motif: matched[0]
        ? `${matched[0]} — linked to the quotation's "${interpretation.primaryTheme}" theme`
        : null,
      mismatch,
    },
    crop: image
      ? { x: Math.floor((image.width - side) / 2), y: Math.floor((image.height - side) / 2), size: side }
      : null,
    matchedMotifs: matched,
  };
}

/**
 * Admits candidates on rights, image and duplicates before scoring (§4), then ranks with a stable
 * tie-break on provider and external ID. Rights-ineligible artwork is never scored.
 */
export function rankArtwork(
  interpretation: QuoteInterpretation,
  records: ArtworkRecord[],
  options: RankingOptions = {},
): { ranked: RankedArtwork[]; top: RankedArtwork[]; rejected: RejectedArtwork[] } {
  const rejected: RejectedArtwork[] = [];
  const seenKeys = new Set<string>();
  const seenMetadata = new Map<string, string>();
  const admitted: ArtworkRecord[] = [];

  for (const record of records) {
    const key = artworkKey(record);
    if (seenKeys.has(key)) continue; // same object returned twice
    seenKeys.add(key);
    if (record.rights.eligibility !== "eligible") {
      rejected.push({ record, reasons: [`rights_${record.rights.eligibility}`, ...record.rights.reasons] });
      continue;
    }
    if (!record.image) {
      rejected.push({ record, reasons: ["no_image"] });
      continue;
    }
    const meta = metadataKey(record);
    const duplicateOf = seenMetadata.get(meta);
    if (duplicateOf) {
      rejected.push({ record, reasons: ["possible_duplicate", duplicateOf] });
      continue;
    }
    seenMetadata.set(meta, key);
    admitted.push(record);
  }

  const ranked = admitted
    .map((record) => scoreArtwork(interpretation, record, options))
    .sort(
      (a, b) =>
        b.scores.total - a.scores.total ||
        a.record.provider.localeCompare(b.record.provider) ||
        a.record.externalId.localeCompare(b.record.externalId, "en", { numeric: true }),
    );
  return { ranked, top: ranked.slice(0, 3), rejected };
}
