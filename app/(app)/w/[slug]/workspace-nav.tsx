"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export function WorkspaceNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const base = `/w/${slug}`;
  const items = [
    { href: base, label: "Overview", exact: true },
    { href: `${base}/quotes`, label: "Quotations" },
    { href: `${base}/artwork`, label: "Artwork" },
    { href: `${base}/settings/sources`, label: "Sources" },
    { href: `${base}/settings/members`, label: "Members" },
    { href: `${base}/settings/brand`, label: "Branding" },
    { href: `${base}/settings`, label: "Settings", exact: true },
  ];
  return (
    <nav aria-label="Workspace" className="-mb-px overflow-x-auto">
      <ul className="flex gap-1">
        {items.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center border-b-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
