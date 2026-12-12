import { Badge } from "@/components/ui/badge";
import type { PublishingPolicy } from "@/lib/calendar/slots";

/** Fixture publishing status until Phase 8 adds connections and sends. */
export function PublishingStatus({ publishing }: { publishing: PublishingPolicy }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-support" data-testid="publishing-status">
      <Badge variant={publishing.enabled ? "info" : "outline"}>
        {publishing.enabled ? "Publishing enabled" : "Publishing off"}
      </Badge>
      <span className="text-muted-foreground">No social account is connected, so nothing will be sent.</span>
    </p>
  );
}
