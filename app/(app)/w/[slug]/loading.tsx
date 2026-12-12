/** Workspace page skeleton (§8: every protected page shows a skeleton while loading). */
export default function WorkspaceLoading() {
  return (
    <div className="grid gap-6" aria-busy="true" aria-live="polite" data-testid="workspace-loading">
      <span className="sr-only">Loading…</span>
      <div className="h-7 w-48 animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
    </div>
  );
}
