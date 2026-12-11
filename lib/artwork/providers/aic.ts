import { z } from "zod";

import { ProviderError, fetchJson } from "@/lib/providers/http";

import {
  creditLine,
  type ArtworkProvider,
  type ArtworkRecord,
  type ArtworkSearch,
  type RightsAssessment,
} from "../types";

/**
 * Art Institute of Chicago adapter (MASTER_PLAN §4: first provider). Uses the documented public
 * API search with a public-domain filter and the IIIF image service. Metadata is CC0; descriptions
 * (CC-BY) are never requested.
 * Docs: https://api.artic.edu/docs/
 */

const API = "https://api.artic.edu/api/v1";
const HOSTS = ["api.artic.edu", "www.artic.edu"];
const IIIF = "https://www.artic.edu/iiif/2";
/**
 * Largest width requested from the IIIF service. AIC documents 843 px as the default display size;
 * larger sizes are served for public-domain images (verified 11 Dec 2026: 1686 px returns 200,
 * service maxArea 28 MP). Scripted image requests must send the documented `AIC-User-Agent`
 * header, or the image service answers 403. The renderer re-measures the delivered bytes before
 * use (Phase 5).
 */
export const AIC_MAX_WIDTH = 1686;

const FIELDS = [
  "id",
  "title",
  "artist_display",
  "date_display",
  "image_id",
  "is_public_domain",
  "copyright_notice",
  "credit_line",
  "thumbnail",
  "classification_title",
  "subject_titles",
  "term_titles",
  "style_title",
  "medium_display",
  "artwork_type_title",
] as const;

const strings = z
  .array(z.string())
  .nullish()
  .transform((v) => v ?? []);

export const aicRecordSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().nullish(),
  artist_display: z.string().nullish(),
  date_display: z.string().nullish(),
  image_id: z
    .string()
    .regex(/^[0-9a-f-]{36}$/)
    .nullish(),
  is_public_domain: z.boolean().nullish(),
  copyright_notice: z.string().nullish(),
  credit_line: z.string().nullish(),
  thumbnail: z
    .object({
      width: z.number().int().positive().nullish(),
      height: z.number().int().positive().nullish(),
      alt_text: z.string().nullish(),
    })
    .nullish(),
  classification_title: z.string().nullish(),
  subject_titles: strings,
  term_titles: strings,
  style_title: z.string().nullish(),
  medium_display: z.string().nullish(),
  artwork_type_title: z.string().nullish(),
});

export type AicRecord = z.infer<typeof aicRecordSchema>;

export function aicRights(record: AicRecord, title: string, artist: string | null): RightsAssessment {
  const reasons: string[] = [];
  if (record.is_public_domain !== true) reasons.push("not_public_domain");
  if (!record.image_id) reasons.push("no_image");
  if (record.copyright_notice) reasons.push("copyright_notice");
  const blocked = reasons.includes("not_public_domain") || reasons.includes("no_image");
  const licenseCode = record.is_public_domain === true ? "public-domain" : "restricted";
  return {
    licenseCode,
    eligibility: blocked ? "blocked" : reasons.length > 0 ? "review" : "eligible",
    reasons,
    evidenceUrl: `https://www.artic.edu/artworks/${record.id}`,
    evidence: {
      source: `${API}/artworks/${record.id}`,
      is_public_domain: record.is_public_domain ?? null,
      copyright_notice: record.copyright_notice ?? null,
      credit_line: record.credit_line ?? null,
      image_id: record.image_id ?? null,
    },
    credit: creditLine({
      title,
      artist,
      date: record.date_display ?? null,
      institution: "Art Institute of Chicago",
      license: licenseCode,
    }),
  };
}

export function normalizeAic(raw: unknown): ArtworkRecord | null {
  const parsed = aicRecordSchema.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;
  const title = (r.title ?? "Untitled").trim().slice(0, 300);
  const artist = r.artist_display?.split("\n")[0]?.trim() || null;
  const width = r.thumbnail?.width ?? null;
  const height = r.thumbnail?.height ?? null;
  const image =
    r.image_id && width && height
      ? {
          url: `${IIIF}/${r.image_id}/full/${Math.min(width, AIC_MAX_WIDTH)},/0/default.jpg`,
          width: Math.min(width, AIC_MAX_WIDTH),
          height: Math.round((height * Math.min(width, AIC_MAX_WIDTH)) / width),
        }
      : null;
  return {
    provider: "aic",
    externalId: String(r.id),
    title,
    artist,
    date: r.date_display ?? null,
    institution: "Art Institute of Chicago",
    objectUrl: `https://www.artic.edu/artworks/${r.id}`,
    image,
    classification: r.classification_title ?? r.artwork_type_title ?? null,
    medium: r.medium_display ?? null,
    keywords: [
      ...r.subject_titles,
      ...r.term_titles,
      ...(r.artwork_type_title ? [r.artwork_type_title] : []),
      ...(r.classification_title ? [r.classification_title] : []),
      ...(r.style_title ? [r.style_title] : []),
    ].map((k) => k.toLowerCase()),
    altText: r.thumbnail?.alt_text ?? null,
    rights: aicRights(r, title, artist),
  };
}

const searchResponse = z.object({ data: z.array(z.unknown()) });
const itemResponse = z.object({ data: z.unknown() });

export class AicProvider implements ArtworkProvider {
  readonly id = "aic" as const;

  constructor(private readonly fetchImpl?: typeof fetch) {}

  private headers() {
    // AIC asks API clients to identify themselves.
    return { "AIC-User-Agent": "VerbumArt (open-source quotation poster tool)" };
  }

  async search(query: ArtworkSearch, signal?: AbortSignal): Promise<ArtworkRecord[]> {
    const q = query.terms.join(" ").slice(0, 200);
    if (!q.trim()) return [];
    const body = {
      q,
      query: { bool: { must: [{ term: { is_public_domain: true } }, { exists: { field: "image_id" } }] } },
      limit: Math.min(Math.max(query.count, 1), 24),
      fields: FIELDS,
    };
    const json = await fetchJson(`${API}/artworks/search`, {
      allowedHosts: HOSTS,
      method: "POST",
      body,
      headers: this.headers(),
      ...(signal ? { signal } : {}),
      ...(this.fetchImpl ? { fetch: this.fetchImpl } : {}),
    });
    const parsed = searchResponse.safeParse(json);
    if (!parsed.success) throw new ProviderError("invalid_response", "Unexpected AIC search response");
    return parsed.data.data.map(normalizeAic).filter((r): r is ArtworkRecord => r !== null);
  }

  async get(externalId: string, signal?: AbortSignal): Promise<ArtworkRecord | null> {
    if (!/^\d{1,10}$/.test(externalId)) return null;
    const json = await fetchJson(`${API}/artworks/${externalId}?fields=${FIELDS.join(",")}`, {
      allowedHosts: HOSTS,
      headers: this.headers(),
      ...(signal ? { signal } : {}),
      ...(this.fetchImpl ? { fetch: this.fetchImpl } : {}),
    });
    const parsed = itemResponse.safeParse(json);
    return parsed.success ? normalizeAic(parsed.data.data) : null;
  }
}
