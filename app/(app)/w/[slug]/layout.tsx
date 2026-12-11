import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS, hasPublishCapability } from "@/lib/workspaces/roles";
import { loadWorkspacePage } from "@/lib/workspaces/page-data";

import { WorkspaceNav } from "./workspace-nav";

export default async function WorkspaceLayout(props: LayoutProps<"/w/[slug]">) {
  const { slug } = await props.params;
  const { membership } = await loadWorkspacePage(slug);

  return (
    <>
      <div className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 pt-8">
          <p className="text-support text-muted-foreground">
            <Link href="/workspaces" className="underline-offset-4 hover:text-foreground hover:underline">
              Workspaces
            </Link>{" "}
            / <span className="text-foreground">{membership.name}</span>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="text-page-title" data-testid="workspace-name">
              {membership.name}
            </h1>
            <Badge
              variant={membership.role === "viewer" ? "outline" : "verified"}
              data-testid="workspace-role"
            >
              {ROLE_LABELS[membership.role]}
            </Badge>
            {membership.role === "editor" && hasPublishCapability(membership.role, membership.canPublish) ? (
              <Badge variant="info">Publisher</Badge>
            ) : null}
          </div>
          <div className="mt-6">
            <WorkspaceNav slug={membership.slug} />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-6 py-10">{props.children}</div>
    </>
  );
}
