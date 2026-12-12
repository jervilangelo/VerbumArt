import { Badge } from "@/components/ui/badge";

const QC = {
  passed: { label: "Ready", variant: "verified" },
  review: { label: "Needs review", variant: "action" },
  failed: { label: "Blocked", variant: "destructive" },
  pending: { label: "Checking", variant: "info" },
} as const;

/** Quality status chip, always with a text label (brand guidelines §8). */
export function QcBadge({ status }: { status: string }) {
  const qc = QC[status as keyof typeof QC] ?? { label: status, variant: "outline" as const };
  return (
    <Badge variant={qc.variant} data-testid="qc-status" data-status={status}>
      {qc.label}
    </Badge>
  );
}
