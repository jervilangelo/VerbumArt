import { Badge } from "@/components/ui/badge";
import type { LatestMatches } from "@/lib/artwork/service";

const SUBSCORES = [
  ["semantic", "Meaning"],
  ["context", "Context"],
  ["crop", "Crop"],
  ["quality", "Quality"],
  ["recency", "Freshness"],
] as const;

const licenseLabel = (code: string) =>
  code === "CC0-1.0" ? "CC0" : code === "public-domain" ? "Public domain" : code;

/** Ranked artwork for a quotation: scores, rationale, rights and credit shown next to each image (brand §8). */
export function MatchPanel({ matches }: { matches: LatestMatches }) {
  const shown = matches.matches.slice(0, 6);
  return (
    <div className="grid gap-4" data-testid="match-panel">
      <p className="text-support text-muted-foreground">
        Ranked {new Date(matches.createdAt).toLocaleString()} ·{" "}
        {matches.matches.filter((m) => m.passed).length} of {matches.matches.length} passed every gate
      </p>
      <ol className="grid gap-4">
        {shown.map((match) => (
          <li
            key={match.id}
            className="grid gap-4 rounded-md border border-border bg-card p-4 sm:grid-cols-[8rem_1fr]"
            data-testid="match-row"
          >
            {match.thumbnailUrl ? (
              // External museum images, shown at their true aspect ratio with no filters (brand §8).
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={match.thumbnailUrl}
                alt={`${match.title}${match.artist ? `, ${match.artist}` : ""}`}
                className="w-32 border border-border object-contain"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="grid h-32 w-32 place-content-center bg-muted text-support text-muted-foreground">
                No preview
              </div>
            )}
            <div className="grid content-start gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-support text-muted-foreground">#{match.rank}</span>
                <Badge variant={match.passed ? "verified" : "action"}>
                  {match.passed ? "Passes" : "Below threshold"}
                </Badge>
                <Badge variant={match.eligibility === "eligible" ? "verified" : "destructive"}>
                  {licenseLabel(match.licenseCode)}
                </Badge>
                <span
                  className="font-semibold tabular-nums"
                  aria-label={`Score ${Math.round(match.score)} of 100`}
                >
                  {Math.round(match.score)}
                </span>
              </div>
              <p className="font-serif text-lg leading-6 font-semibold">{match.title}</p>
              <p className="text-support">{match.credit}</p>
              <dl className="flex flex-wrap gap-x-4 gap-y-1 text-support text-muted-foreground">
                {SUBSCORES.map(([key, label]) => (
                  <div key={key} className="flex gap-1">
                    <dt>{label}</dt>
                    <dd className="text-foreground tabular-nums">{Math.round(match.subscores[key] ?? 0)}</dd>
                  </div>
                ))}
              </dl>
              {match.motif ? <p className="text-support">Why: {match.motif}.</p> : null}
              <p className="text-support text-sienna">Watch: {match.mismatch}</p>
              <p className="flex flex-wrap gap-4 text-support">
                <a
                  className="text-primary underline underline-offset-4"
                  href={match.objectUrl}
                  rel="noreferrer nofollow"
                >
                  Museum record
                </a>
                <a
                  className="text-primary underline underline-offset-4"
                  href={match.evidenceUrl}
                  rel="noreferrer nofollow"
                >
                  Rights evidence
                </a>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
