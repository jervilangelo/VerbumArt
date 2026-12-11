import type { Metadata } from "next";

import { LogoSymbol } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { listArtworks } from "@/lib/artwork/service";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

export const metadata: Metadata = { title: "Artwork" };

export default async function ArtworkPage(props: PageProps<"/w/[slug]/artwork">) {
  const { supabase, membership } = await loadWorkspacePage((await props.params).slug);
  const artworks = await listArtworks(supabase, membership.id);

  return (
    <section aria-labelledby="artwork-title">
      <h2 id="artwork-title" className="text-section">
        Artwork
      </h2>
      <p className="mt-1 max-w-[62ch] text-muted-foreground">
        Public-domain and CC0 works considered for this workspace&apos;s quotations, with their rights
        evidence. Find artwork from an eligible quotation&apos;s page.
      </p>
      {artworks.length === 0 ? (
        <div
          className="mt-6 flex items-start gap-4 rounded-md border border-dashed border-border p-6"
          data-testid="artwork-empty"
        >
          <LogoSymbol size={32} />
          <p className="text-muted-foreground">
            No artwork yet. Open an eligible quotation and choose Find artwork.
          </p>
        </div>
      ) : (
        <ul
          className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Artwork"
          data-testid="artwork-grid"
        >
          {artworks.map((art) => (
            <li key={art.id} className="grid content-start gap-3 rounded-md border border-border bg-card p-4">
              {art.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={art.thumbnailUrl}
                  alt={`${art.title}${art.artist ? `, ${art.artist}` : ""}`}
                  className="max-h-56 w-full border border-border object-contain"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ) : null}
              <p className="font-serif text-lg leading-6 font-semibold">{art.title}</p>
              <p className="text-support">{art.credit}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant={art.eligibility === "eligible" ? "verified" : "destructive"}>
                  {art.eligibility === "eligible"
                    ? "Rights cleared"
                    : `Rights ${art.eligibility ?? "unknown"}`}
                </Badge>
                <a
                  className="text-support text-primary underline underline-offset-4"
                  href={art.objectUrl}
                  rel="noreferrer nofollow"
                >
                  Museum record
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
