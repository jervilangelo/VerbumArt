import type { Metadata } from "next";

import { AppHeader } from "@/components/app-header";

export const metadata: Metadata = { robots: { index: false } };

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <AppHeader />
      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
    </>
  );
}
