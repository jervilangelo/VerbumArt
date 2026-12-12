import type { Metadata } from "next";
import Link from "next/link";

import { LogoSymbol } from "@/components/brand/logo";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

export const metadata: Metadata = { title: "History" };

/** Publication receipts arrive with Phase 8; until then history is always empty. */
export default async function HistoryPage(props: PageProps<"/w/[slug]/history">) {
  const { membership } = await loadWorkspacePage((await props.params).slug);
  return (
    <section aria-labelledby="history-title" className="grid gap-6">
      <div>
        <h2 id="history-title" className="text-section">
          History
        </h2>
        <p className="mt-1 max-w-[62ch] text-muted-foreground">
          Published posts with their receipts, captions and source evidence.
        </p>
      </div>
      <div
        className="flex items-start gap-4 rounded-md border border-dashed border-border p-6"
        data-testid="history-empty"
      >
        <LogoSymbol size={32} />
        <p className="text-muted-foreground">
          Nothing published yet. Your first post will appear here once publishing is connected.{" "}
          <Link className="text-primary underline underline-offset-4" href={`/w/${membership.slug}/queue`}>
            Open the queue
          </Link>
        </p>
      </div>
    </section>
  );
}
