import { ArrowUpRight, Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { site } from "@/lib/site";

const workflow = [
  {
    title: "Discover and verify",
    body: "Collect quotations from permitted sources and check the exact words, author and edition against primary evidence.",
  },
  {
    title: "Interpret and curate",
    body: "Read the quotation's themes and rank public-domain artwork whose rights are documented down to the image file.",
  },
  {
    title: "Compose",
    body: "Set the text over the artwork with deterministic typography and the workspace's own branding.",
  },
  {
    title: "Check",
    body: "Compare the rendered words, citation, contrast, layout and rights against hard gates that no approval can override.",
  },
  {
    title: "Publish under policy",
    body: "Send to a Facebook Page on the workspace's schedule, after human approval unless the workspace has signed off on autonomy.",
  },
] as const;

const principles = [
  { title: "Cite everything.", body: "A quotation without a source is a draft." },
  { title: "Rights before beauty.", body: "No artwork is used until its reuse is proven." },
  { title: "The art leads.", body: "The platform frames the work and never competes with it." },
  { title: "Humans hold the pen.", body: "Automation drafts and checks. People set policy and approve." },
  {
    title: "Open by design.",
    body: "Replaceable adapters, documented contracts and a community-owned roadmap.",
  },
] as const;

const milestones = [
  { phase: "Phase 0", title: "Brand identity", state: "Complete", variant: "verified" },
  { phase: "Phase 1", title: "Application foundation", state: "Complete", variant: "verified" },
  { phase: "Phase 2", title: "Accounts and workspaces", state: "In this release", variant: "info" },
  { phase: "Phase 3", title: "Quotation research and verification", state: "Next", variant: "action" },
  {
    phase: "Phases 4–11",
    title: "Artwork, rendering, publishing and open-source release",
    state: "Planned",
    variant: "outline",
  },
] as const;

export default function HomePage() {
  return (
    <>
      <section aria-labelledby="hero-title" className="mx-auto max-w-6xl px-6 pt-16 pb-20 md:pt-24 md:pb-28">
        <div className="grid items-start gap-12 md:grid-cols-12 md:gap-6">
          <div className="md:col-span-7">
            <p className="text-eyebrow text-sienna">Open-source editorial studio</p>
            <h1 id="hero-title" className="mt-4 max-w-[16ch] text-display text-balance">
              {site.tagline}
            </h1>
            <p className="mt-6 max-w-[62ch] text-lg leading-7 text-muted-foreground">{site.description}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <a href={`${site.repositoryUrl}/blob/main/MASTER_PLAN.md`}>Read the master plan</a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href={site.repositoryUrl}>
                  View the source
                  <ArrowUpRight aria-hidden strokeWidth={1.5} />
                </a>
              </Button>
            </div>
            <p
              role="status"
              className="mt-6 flex max-w-[62ch] items-start gap-2 text-support text-muted-foreground"
              data-testid="availability"
            >
              <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-slate" strokeWidth={1.5} />
              Accounts and workspaces are open. The editorial pipeline is still being built.
            </p>
          </div>

          <figure className="md:col-span-5 md:col-start-8 md:mt-10" aria-labelledby="example-caption">
            <div className="rounded-md border border-border bg-card p-6 sm:p-8">
              <p className="text-eyebrow text-muted-foreground">Quotation record</p>
              <blockquote className="mt-5">
                <p className="text-quote sm:text-[1.5rem] sm:leading-8">
                  “A thing of beauty is a joy for ever:”
                </p>
              </blockquote>
              <p className="mt-4 text-support text-muted-foreground">
                — John Keats, <cite>Endymion: A Poetic Romance</cite>, Book I, line 1. London: Taylor and
                Hessey, 1818.
              </p>
              <ul className="mt-6 flex flex-wrap gap-2" aria-label="Record status">
                <li>
                  <Badge variant="verified">Verified · exact</Badge>
                </li>
                <li>
                  <Badge variant="verified">Public domain</Badge>
                </li>
                <li>
                  <Badge variant="action">Awaiting artwork</Badge>
                </li>
              </ul>
            </div>
            <figcaption id="example-caption" className="mt-3 text-support text-muted-foreground">
              An illustration of how a record reads. Not live data.
            </figcaption>
          </figure>
        </div>
      </section>

      <section id="workflow" aria-labelledby="workflow-title" className="border-y border-border bg-muted/50">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:grid-cols-12 md:gap-6">
          <div className="md:col-span-4">
            <p className="text-eyebrow text-sienna">Workflow</p>
            <h2 id="workflow-title" className="mt-3 text-page-title">
              From citation to Page, with every step on the record.
            </h2>
            <p className="mt-4 max-w-[48ch] text-muted-foreground">
              The pipeline VerbumArt is being built to run. Each stage leaves evidence that the next one
              checks.
            </p>
          </div>
          <ol className="md:col-span-7 md:col-start-6">
            {workflow.map((step, index) => (
              <li
                key={step.title}
                className="flex gap-6 border-t border-border py-6 first:border-t-0 first:pt-0"
              >
                <span
                  aria-hidden
                  className="w-8 shrink-0 font-serif text-2xl leading-8 text-sienna tabular-nums"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-lg leading-7 font-semibold">{step.title}</h3>
                  <p className="mt-1 max-w-[62ch] text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="principles" aria-labelledby="principles-title" className="mx-auto max-w-6xl px-6 py-20">
        <p className="text-eyebrow text-sienna">Principles</p>
        <h2 id="principles-title" className="mt-3 max-w-[24ch] text-page-title">
          Built like a publishing house, not a content mill.
        </h2>
        <ul className="mt-10 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {principles.map((principle) => (
            <li key={principle.title} className="border-l-2 border-primary pl-4">
              <h3 className="font-serif text-xl leading-7 font-semibold">{principle.title}</h3>
              <p className="mt-1 text-muted-foreground">{principle.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="status" aria-labelledby="status-title" className="border-t border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <p className="text-eyebrow text-sienna">Status</p>
          <h2 id="status-title" className="mt-3 text-page-title">
            Where the build stands
          </h2>
          <p className="mt-4 max-w-[62ch] text-muted-foreground">
            VerbumArt is in early development. Accounts, workspaces, roles and branding are available; the
            editorial pipeline is not yet.
          </p>
          <ul className="mt-8 divide-y rounded-md border border-border bg-card">
            {milestones.map((milestone) => (
              <li
                key={milestone.phase}
                className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <p>
                  <span className="mr-3 text-support font-semibold text-muted-foreground">
                    {milestone.phase}
                  </span>
                  <span className="font-semibold">{milestone.title}</span>
                </p>
                <Badge variant={milestone.variant}>{milestone.state}</Badge>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
