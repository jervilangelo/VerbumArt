"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
  exact?: boolean;
}

function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Tabs on wide screens; a labelled disclosure on narrow screens (§8: desktop navigation collapses
 * to labelled mobile navigation). The disclosure closes after navigation.
 */
export function TabNav({ label, items, testId }: { label: string; items: NavItem[]; testId?: string }) {
  const pathname = usePathname();
  const details = useRef<HTMLDetailsElement>(null);
  const current = items.find((item) => isActive(pathname, item));

  useEffect(() => {
    if (details.current) details.current.open = false;
  }, [pathname]);

  const links = (className: (active: boolean) => string) =>
    items.map((item) => {
      const active = item === current;
      return (
        <li key={item.href}>
          <Link href={item.href} aria-current={active ? "page" : undefined} className={className(active)}>
            {item.label}
          </Link>
        </li>
      );
    });

  return (
    <nav aria-label={label} data-testid={testId}>
      <details ref={details} className="group md:hidden">
        <summary className="flex h-11 cursor-pointer list-none items-center justify-between rounded-sm border border-input bg-card px-3 font-semibold [&::-webkit-details-marker]:hidden">
          <span>
            <span className="sr-only">{label}: </span>
            {current?.label ?? label}
          </span>
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <ul className="mt-1 grid rounded-sm border border-border bg-card py-1">
          {links((active) =>
            cn(
              "flex h-11 items-center px-3 text-sm font-semibold",
              active
                ? "text-foreground underline underline-offset-4"
                : "text-muted-foreground hover:text-foreground",
            ),
          )}
        </ul>
      </details>
      <ul className="-mb-px hidden gap-1 overflow-x-auto md:flex">
        {links((active) =>
          cn(
            "inline-flex h-11 items-center border-b-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors",
            active
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          ),
        )}
      </ul>
    </nav>
  );
}

export function WorkspaceNav({ slug }: { slug: string }) {
  const base = `/w/${slug}`;
  return (
    <TabNav
      label="Workspace"
      testId="workspace-nav"
      items={[
        { href: base, label: "Overview", exact: true },
        { href: `${base}/quotes`, label: "Quotations" },
        { href: `${base}/artwork`, label: "Artwork" },
        { href: `${base}/studio`, label: "Studio" },
        { href: `${base}/posters`, label: "Posters" },
        { href: `${base}/queue`, label: "Queue" },
        { href: `${base}/calendar`, label: "Calendar" },
        { href: `${base}/history`, label: "History" },
        { href: `${base}/settings`, label: "Settings" },
      ]}
    />
  );
}

export function SettingsNav({ slug }: { slug: string }) {
  const base = `/w/${slug}/settings`;
  return (
    <TabNav
      label="Settings"
      items={[
        { href: base, label: "General", exact: true },
        { href: `${base}/members`, label: "Members" },
        { href: `${base}/brand`, label: "Branding" },
        { href: `${base}/sources`, label: "Sources" },
      ]}
    />
  );
}
