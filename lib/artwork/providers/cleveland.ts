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
 * Cleveland Museum of Art Open Access adapter (MASTER_PLAN §4: second provider). Filters to CC0
 * works with images and verifies the specific object and image rights fields.
 * Docs: https://openaccess-api.clevelandart.org/
 */

const API = "https://openaccess-api.clevelandart.org/api";
const HOSTS = ["openaccess-api.clevelandart.org"];
const IMAGE_HOST = "openaccess-cdn.clevelandart.org";

const rendition = z
  .object({
    url: z.string().url(),
    width: z.union([z.string(), z.number()]).transform(Number),
    height: z.union([z.string(), z.number()]).transform(Number),
  })
  .nullish();

export const clevelandRecordSchema = z.object({
  id: z.number().int().positive(),
  accession_number: z.string().nullish(),
  share_license_status: z.string().nullish(),
  title: z.string().nullish(),
  creation_date: z.string().nullish(),
  creators: z
    .array(z.object({ description: z.string().nullish(), role: z.string().nullish() }))
    .nullish()
    .transform((v) => v ?? []),
  type: z.string().nullish(),
  technique: z.string().nullish(),
  department: z.string().nullish(),
  url: z.string().url().nullish(),
  images: z.object({ web: rendition, print: rendition }).partial().nullish(),
  image_copyright: z.string().nullish(),
  copyright: z.string().nullish(),
  credit_line: z.string().nullish(),
});

export type ClevelandRecord = z.infer<typeof clevelandRecordSchema>;

export function clevelandRights(
  record: ClevelandRecord,
  title: string,
  artist: string | null,
  hasImage: boolean,
): RightsAssessment {
  const reasons: string[] = [];
  const cc0 = record.share_license_status === "CC0";
  if (!cc0) reasons.push("not_cc0");
  if (!hasImage) reasons.push("no_image");
  if (record.copyright) reasons.push("copyright_notice");
  if (record.image_copyright) reasons.push("image_rights_conflict");
  const blocked = !cc0 || !hasImage;
  const licenseCode = cc0 ? "CC0-1.0" : "restricted";
  return {
    licenseCode,
    eligibility: blocked ? "blocked" : reasons.length > 0 ? "review" : "eligible",
    reasons,
    evidenceUrl: record.url ?? `https://clevelandart.org/art/${record.accession_number ?? record.id}`,
    evidence: {
      source: `${API}/artworks/${record.id}`,
      share_license_status: record.share_license_status ?? null,
      copyright: record.copyright ?? null,
      image_copyright: record.image_copyright ?? null,
      credit_line: record.credit_line ?? null,
    },
    credit: creditLine({
      title,
      artist,
      date: record.creation_date ?? null,
      institution: "Cleveland Museum of Art",
      license: licenseCode,
    }),
  };
}

export function normalizeCleveland(raw: unknown): ArtworkRecord | null {
  const parsed = clevelandRecordSchema.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;
  const title = (r.title ?? "Untitled").trim().slice(0, 300);
  const artist =
    r.creators.find((c) => c.role === "artist")?.description?.trim() ||
    r.creators[0]?.description?.trim() ||
    null;
  const best = r.images?.print ?? r.images?.web ?? null;
  const image =
    best && new URL(best.url).hostname === IMAGE_HOST && best.width > 0 && best.height > 0
      ? { url: best.url, width: best.width, height: best.height }
      : null;
  return {
    provider: "cleveland",
    externalId: String(r.id),
    title,
    artist,
    date: r.creation_date ?? null,
    institution: "Cleveland Museum of Art",
    objectUrl: r.url ?? `https://clevelandart.org/art/${r.accession_number ?? r.id}`,
    image,
    classification: r.type ?? null,
    medium: r.technique ?? null,
    keywords: [r.type, r.technique, r.department]
      .filter((v): v is string => Boolean(v))
      .map((k) => k.toLowerCase()),
    altText: null,
    rights: clevelandRights(r, title, artist, image !== null),
  };
}

const searchResponse = z.object({ data: z.array(z.unknown()) });
const itemResponse = z.object({ data: z.unknown() });

export class ClevelandProvider implements ArtworkProvider {
  readonly id = "cleveland" as const;

  constructor(private readonly fetchImpl?: typeof fetch) {}

  /**
   * Cleveland's full-text search matches all words of a query, so several motifs together rarely
   * match anything. Each term (up to three) is searched separately and the results merged.
   */
  async search(query: ArtworkSearch, signal?: AbortSignal): Promise<ArtworkRecord[]> {
    const terms = query.terms
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 3);
    if (terms.length === 0) return [];
    const total = Math.min(Math.max(query.count, 1), 24);
    const perTerm = Math.ceil(total / terms.length);
    const pages = await Promise.all(
      terms.map(async (term) => {
        const params = new URLSearchParams({
          q: term.slice(0, 100),
          cc0: "1",
          has_image: "1",
          limit: String(perTerm),
        });
        const json = await fetchJson(`${API}/artworks/?${params}`, {
          allowedHosts: HOSTS,
          ...(signal ? { signal } : {}),
          ...(this.fetchImpl ? { fetch: this.fetchImpl } : {}),
        });
        const parsed = searchResponse.safeParse(json);
        if (!parsed.success)
          throw new ProviderError("invalid_response", "Unexpected Cleveland search response");
        return parsed.data.data.map(normalizeCleveland).filter((r): r is ArtworkRecord => r !== null);
      }),
    );
    const merged = new Map<string, ArtworkRecord>();
    for (const record of pages.flat())
      if (!merged.has(record.externalId)) merged.set(record.externalId, record);
    return [...merged.values()].slice(0, total);
  }

  async get(externalId: string, signal?: AbortSignal): Promise<ArtworkRecord | null> {
    if (!/^\d{1,10}$/.test(externalId)) return null;
    const json = await fetchJson(`${API}/artworks/${externalId}`, {
      allowedHosts: HOSTS,
      ...(signal ? { signal } : {}),
      ...(this.fetchImpl ? { fetch: this.fetchImpl } : {}),
    });
    const parsed = itemResponse.safeParse(json);
    return parsed.success ? normalizeCleveland(parsed.data.data) : null;
  }
}
