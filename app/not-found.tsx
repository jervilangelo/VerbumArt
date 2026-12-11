import Link from "next/link";

import { LogoSymbol } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-start px-6 py-24">
      <LogoSymbol size={48} />
      <p className="mt-8 text-eyebrow text-sienna">Not found</p>
      <h1 className="mt-3 text-page-title">This page is not in the collection.</h1>
      <p className="mt-4 text-muted-foreground">
        The address may be mistyped, or the page may belong to a part of VerbumArt that has not been built
        yet.
      </p>
      <Button asChild className="mt-8">
        <Link href="/">Return home</Link>
      </Button>
    </section>
  );
}
