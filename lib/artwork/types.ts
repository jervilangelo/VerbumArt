/**
 * Artwork contracts (MASTER_PLAN §3 artwork-curator, §4 artwork discovery and ranking).
 * Providers normalize museum records into ArtworkRecord; rights are assessed per record and image.
 */

export const ARTWORK_PROVIDERS = ["aic", "cleveland"] as const;
export type ArtworkProviderId = (typeof ARTWORK_PROVIDERS)[number];

export type LicenseCode = "public-domain" | "CC0-1.0" | "restricted" | "unknown";
export type RightsEligibility = "eligible" | "review" | "blocked";

export interface RightsAssessment {
  licenseCode: LicenseCode;
  eligibility: RightsEligibility;
  /** Reason codes when not eligible: not_public_domain, no_image, copyright_notice, image_rights_conflict, … */
  reasons: string[];
  /** Human-checkable page for the object and its rights statement. */
  evidenceUrl: string;
  /** The raw rights fields the decision was based on, kept as evidence. */
  evidence: Record<string, unknown>;
  credit: string;
}

export interface ImageRendition {
  url: string;
  /** Pixel size of the largest rendition VerbumArt will request from the provider. */
  width: number;
  height: number;
}

export interface ArtworkRecord {
  provider: ArtworkProviderId;
  externalId: string;
  title: string;
  artist: string | null;
  date: string | null;
  institution: string;
  objectUrl: string;
  image: ImageRendition | null;
  classification: string | null;
  medium: string | null;
  /** Searchable vocabulary: subjects, terms, type and title words from the provider. */
  keywords: string[];
  altText: string | null;
  rights: RightsAssessment;
}

export interface ArtworkSearch {
  terms: string[];
  /** At most 24 metadata candidates across providers (§4). */
  count: number;
}

export interface ArtworkProvider {
  readonly id: ArtworkProviderId;
  search(query: ArtworkSearch, signal?: AbortSignal): Promise<ArtworkRecord[]>;
  get(externalId: string, signal?: AbortSignal): Promise<ArtworkRecord | null>;
}

export function creditLine(parts: {
  title: string;
  artist: string | null;
  date: string | null;
  institution: string;
  license: LicenseCode;
}): string {
  const license =
    parts.license === "CC0-1.0"
      ? "CC0 1.0"
      : parts.license === "public-domain"
        ? "Public domain"
        : "Rights unconfirmed";
  return [parts.title, parts.artist, parts.date, parts.institution, license].filter(Boolean).join(". ") + ".";
}
