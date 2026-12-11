import { LogoSymbol } from "@/components/brand/logo";
import { site } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-10 text-support text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <LogoSymbol size={24} />
          <p>
            <span className="font-semibold text-foreground">{site.name}</span> · {site.tagline}
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          <li>
            <a className="underline-offset-4 hover:text-foreground hover:underline" href={site.repositoryUrl}>
              Source on GitHub
            </a>
          </li>
          <li>
            <a
              className="underline-offset-4 hover:text-foreground hover:underline"
              href={`${site.repositoryUrl}/blob/main/MASTER_PLAN.md`}
            >
              Master plan
            </a>
          </li>
          <li>
            <a
              className="underline-offset-4 hover:text-foreground hover:underline"
              href={`${site.repositoryUrl}/blob/main/docs/branding/BRAND_GUIDELINES.md`}
            >
              Brand guidelines
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
