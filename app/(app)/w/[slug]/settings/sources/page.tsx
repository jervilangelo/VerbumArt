import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { listSources } from "@/lib/quotes/service";
import { atLeast } from "@/lib/workspaces/roles";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

import { CreateSourceForm, EditSourceForm } from "./source-forms";

export const metadata: Metadata = { title: "Sources" };

const ACCESS_LABEL: Record<string, string> = {
  manual: "Manual entry",
  feed: "Official feed",
  api: "Official API",
  permitted_automation: "Permitted automation",
};

export default async function SourcesPage(props: PageProps<"/w/[slug]/settings/sources">) {
  const { supabase, membership } = await loadWorkspacePage((await props.params).slug);
  const sources = await listSources(supabase, membership.id);
  const isAdmin = atLeast(membership.role, "admin");
  const scope = { workspaceId: membership.id, slug: membership.slug };

  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-6">
      <section className="lg:col-span-7" aria-labelledby="sources-title">
        <h2 id="sources-title" className="text-section">
          Quotation sources
        </h2>
        <p className="mt-1 max-w-[62ch] text-muted-foreground">
          Where quotations come from, and what each source permits. Automated discovery runs only for sources
          whose terms allow it and are recorded here. Reuse of the words is a separate decision, made per
          quotation.
        </p>
        <ul className="mt-6 divide-y divide-border" aria-label="Sources">
          {sources.map((source) => (
            <li key={source.id} className="grid gap-3 py-5" data-testid="source-row">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{source.name}</span>
                <Badge variant={source.enabled ? "verified" : "outline"}>
                  {source.enabled ? "Enabled" : "Disabled"}
                </Badge>
                <Badge variant="info">{ACCESS_LABEL[source.accessMode] ?? source.accessMode}</Badge>
              </div>
              <p className="text-support text-muted-foreground">
                Automated access: {source.permissions.automatedAccess} · Quotation reuse:{" "}
                {source.permissions.reuse}
                {source.checkedAt ? ` · checked ${new Date(source.checkedAt).toLocaleDateString()}` : ""}
              </p>
              {isAdmin ? (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-primary">Edit</summary>
                  <div className="mt-4">
                    <EditSourceForm key={`${source.id}:${source.version}`} scope={scope} source={source} />
                  </div>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      {isAdmin ? (
        <section className="lg:col-span-4 lg:col-start-9" aria-labelledby="new-source-title">
          <div className="rounded-md border border-border bg-card p-6">
            <h2 id="new-source-title" className="text-section">
              Add a source
            </h2>
            <p className="mt-1 mb-6 text-support text-muted-foreground">
              Record the permission evidence before choosing an automated mode.
            </p>
            {/* Remounts (clearing its fields) once the new source appears. */}
            <CreateSourceForm key={sources.length} scope={scope} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
