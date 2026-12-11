import aicSnapshot from "../fixtures/aic.json";
import clevelandSnapshot from "../fixtures/cleveland.json";
import { stems } from "../rank";
import type { ArtworkProvider, ArtworkProviderId, ArtworkRecord, ArtworkSearch } from "../types";

import { normalizeAic } from "./aic";
import { normalizeCleveland } from "./cleveland";

/**
 * Serves recorded CC0 metadata snapshots (lib/artwork/fixtures, retrieved 11 Dec 2026) through the
 * provider contract. Used in the `test` environment so CI and browser tests never depend on live
 * museum APIs. Matching is a simple keyword overlap.
 */
function load(provider: ArtworkProviderId): ArtworkRecord[] {
  const items =
    provider === "aic"
      ? [...aicSnapshot.items, ...(aicSnapshot.negatives ?? [])].map((i) => normalizeAic(i.record))
      : clevelandSnapshot.items.map((i) => normalizeCleveland(i.record));
  return items.filter((r): r is ArtworkRecord => r !== null);
}

export class FixtureArtworkProvider implements ArtworkProvider {
  private readonly records: ArtworkRecord[];

  constructor(readonly id: ArtworkProviderId) {
    this.records = load(id);
  }

  async search(query: ArtworkSearch): Promise<ArtworkRecord[]> {
    const wanted = stems(query.terms.join(" "));
    if (wanted.size === 0) return [];
    const scored = this.records
      .map((record) => {
        const vocabulary = stems(`${record.title} ${record.keywords.join(" ")} ${record.altText ?? ""}`);
        return { record, hits: [...wanted].filter((w) => vocabulary.has(w)).length };
      })
      .filter((entry) => entry.hits > 0)
      .sort((a, b) => b.hits - a.hits || a.record.externalId.localeCompare(b.record.externalId));
    const unique = new Map(scored.map((s) => [s.record.externalId, s.record]));
    return [...unique.values()].slice(0, Math.min(query.count, 24));
  }

  async get(externalId: string): Promise<ArtworkRecord | null> {
    return this.records.find((r) => r.externalId === externalId) ?? null;
  }
}
