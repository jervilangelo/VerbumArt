import { Badge } from "@/components/ui/badge";
import { reasonLabel } from "@/lib/quotes/eligibility";

/** Verification and eligibility chips. Colour is never the only signal: every chip has words. */
const STATUS: Record<
  string,
  { label: string; variant: "verified" | "action" | "info" | "destructive" | "outline" }
> = {
  verified_exact: { label: "Verified · exact", variant: "verified" },
  verified_edited: { label: "Verified · edited", variant: "info" },
  paraphrase: { label: "Paraphrase", variant: "action" },
  unverified: { label: "Unverified", variant: "outline" },
  misattributed: { label: "Misattributed", variant: "destructive" },
  disputed: { label: "Disputed", variant: "destructive" },
};

export function VerificationBadge({ status }: { status: string | null }) {
  const entry = status ? STATUS[status] : null;
  return <Badge variant={entry?.variant ?? "outline"}>{entry?.label ?? "Not verified"}</Badge>;
}

export function EligibilityBadge({ eligible, reasons }: { eligible: boolean; reasons: string[] }) {
  if (eligible) return <Badge variant="verified">Eligible</Badge>;
  return (
    <Badge variant="action" title={reasons.map(reasonLabel).join(", ")}>
      Needs review
    </Badge>
  );
}

export function ReasonList({ reasons }: { reasons: string[] }) {
  if (reasons.length === 0) return null;
  return (
    <ul className="grid gap-1 text-support" aria-label="Why this quotation is not eligible">
      {reasons.map((code) => (
        <li key={code} className="text-sienna">
          · {reasonLabel(code)}
        </li>
      ))}
    </ul>
  );
}
