/** Platform copy from docs/branding/BRAND_GUIDELINES.md §14. */
export const site = {
  name: "VerbumArt",
  tagline: "Verified words, composed with art.",
  description:
    "VerbumArt turns verified quotations into composed social posters. It checks the words and the source edition, ranks public-domain artwork with traceable rights, sets the text with deterministic typography, and publishes on your workspace's schedule and approval rules.",
  repositoryUrl: "https://github.com/jervilangelo/VerbumArt",
  themeColor: { light: "#FAF8F4", dark: "#191B19", brand: "#284437" },
} as const;

export const primaryNav = [
  { href: "/#workflow", label: "Workflow" },
  { href: "/#principles", label: "Principles" },
  { href: "/#status", label: "Status" },
] as const;
