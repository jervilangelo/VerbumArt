# VerbumArt brand guidelines

**Verified words, composed with art.**
Phase 0 · Brand identity and design foundation · Version 1.0 · 10 December 2026

![VerbumArt brand board](../../assets/branding/previews/brand-board.png)

These guidelines define the identity of the **VerbumArt platform**: the open-source product, its repository, documentation and application shell. They do not define the look of posters published by a workspace. Each workspace, including the pilot workspace The Bruised Pilgrim, keeps its own publishing identity through workspace branding configuration (see [§13](#13-platform-identity-vs-workspace-identity)).

## Contents

1. [Brand overview and philosophy](#1-brand-overview-and-philosophy)
2. [Selected logo concept and rationale](#2-selected-logo-concept-and-rationale)
3. [Logo variations and usage](#3-logo-variations-and-usage)
4. [Clear space and minimum size](#4-clear-space-and-minimum-size)
5. [Colour palette](#5-colour-palette)
6. [Typography](#6-typography)
7. [Light and dark themes](#7-light-and-dark-themes)
8. [Iconography and visual language](#8-iconography-and-visual-language)
9. [Logo misuse](#9-logo-misuse)
10. [Accessibility](#10-accessibility)
11. [Asset directory](#11-asset-directory)
12. [Application integration](#12-application-integration)
13. [Platform identity vs workspace identity](#13-platform-identity-vs-workspace-identity)
14. [Messaging](#14-messaging)
15. [Concept exploration record](#15-concept-exploration-record)
16. [Quality assurance record and open items](#16-quality-assurance-record-and-open-items)

---

## 1. Brand overview and philosophy

VerbumArt turns verified quotations into composed, rights-cleared artwork for social publishing. *Verbum* is Latin for "word". The name pairs the word with the picture, and the identity does the same.

The identity should feel like **a fine-art museum, a respected publishing house and a precise software tool** met in one place. In practice:

- **Editorial before promotional.** Type, proportion and white space carry the brand. Effects and ornament don't.
- **Evidence is part of the aesthetic.** Citations, provenance and credit lines are designed elements, not fine print.
- **The art leads.** Platform chrome stays quiet and neutral so that public-domain paintings and each workspace's styling come first.
- **Craft over trend.** Exact geometry, licensed open fonts and accessible colour, built to last longer than a product cycle.

**Brief summary** (logo-design skill, Phase 1). Audience: independent curators, editors, cultural and community publishers, and open-source operators. Adjectives: *intellectual, artistic, timeless, modern, technically precise.* Category clichés avoided: robots, brains, sparkles, gradients, generic quotation-mark bubbles, paintbrush-and-palette clip art, and SaaS blue and purple. Constraints: legible at 16 px, works in one colour, reproducible as clean SVG, and neutral enough to sit beside many workspace brands.

## 2. Selected logo concept and rationale

### The Open Canvas

> A canvas left open at one corner, holding a single typeset line. The composition is never closed.

![Symbol](../../assets/branding/logo/verbumart-symbol-light.svg)

The symbol is a rounded square frame (the canvas, the poster, the screen) with its top-right corner removed. Inside, one heavy bar sits on the lower-left margin. That bar is a line of type, a caption, the quotation set into the picture.

- **Art.** The frame is the canvas every VerbumArt poster is composed on.
- **Word.** The bar is the typeset line: the verified quotation placed in its region of the layout.
- **Composition.** One weight, 24 units, governs everything: frame, line, margins and gaps. The line sits one weight in from the inner edges and stops exactly where the frame opens, so the opening and the text are tied by one vertical axis.
- **Openness.** The missing corner reads as an open canvas, an open-source project and a workflow that stays editable. It also removes the "closed box" look of generic image icons.
- **Practicality.** It is built from geometric primitives only: one weight, two radii (36 outer and 12 inner) and no strokes, gradients or text. It works as an app icon, in one colour and reversed, with a heavier small-size cut for 16 px.

**Selection.** The maintainer chose this direction on 10 December 2026 after reviewing the three concepts. It closes the master plan's requirement to record selection with the maintainer. My original scoring had ranked Concept C first (see [§15](#15-concept-exploration-record)). The maintainer preferred B's modern-software character and app-icon strength, and B was then refined to fix the issues the scoring had found.

**Wordmark.** "VerbumArt" in Source Sans 3 SemiBold with tracking of −8/1000 em, converted to outlines. The humanist sans matches the symbol's geometric, software-forward voice. The camel-case A marks where *Verbum* and *Art* meet. Editorial character comes from Source Serif 4 in headlines and quotations (§6), not from the logo.

## 3. Logo variations and usage

| Lockup | Use it for | Files |
|---|---|---|
| **Primary: horizontal** (symbol + wordmark) | README header, app shell header, documentation, most contexts | `verbumart-horizontal-{light,dark,black,white}.svg` |
| **Secondary: stacked** | Square or centred placements: splash screens, title slides, merch, social avatars with room | `verbumart-stacked-{…}.svg` |
| **Symbol** | App icon, favicon, avatars, small UI, watermark-free platform marks | `verbumart-symbol-{…}.svg` |
| **Wordmark** | Running text contexts where the symbol already appears nearby, footers, legal lines | `verbumart-wordmark-{…}.svg` |

| Mode | Symbol | Wordmark | Background |
|---|---|---|---|
| `light` | Gallery Green `#284437` | Ink `#23211F` | Vellum, Paper or any light neutral |
| `dark` | Gallery Green L `#A9C9B2` | Parchment `#F5F1E9` | Night `#191B19`, Night surface `#242722` |
| `black` | `#000000` | `#000000` | One-colour print, fax, engraving, stamps |
| `white` | `#FFFFFF` | `#FFFFFF` | Photography, Gallery Green and other dark fills |

**Lockup geometry.** In the horizontal lockup the symbol is 184 units square. The wordmark cap height is 0.40 × the symbol height, centred on the symbol's middle, and the gap between them is 1.5 *x*. In the stacked lockup the wordmark cap height is 0.30 × the symbol height, with the same 1.5 *x* gap. Never rebuild lockups by hand. Use the supplied files.

**Small-size cut.** At 24 px and below, use the favicon geometry (`icons/favicon.svg`): weight 32 instead of 24, a larger corner opening and a shorter line, so the counters stay open on a pixel grid.

## 4. Clear space and minimum size

**Unit *x*** = the symbol's line weight (24 units, or 13 % of symbol height).

- **Clear space:** keep at least **2 *x*** of empty space on all sides of every lockup and of the symbol. No text, edge or other logo may enter it.
- **App icons:** the supplied icons already include padding. The symbol occupies 54 % of the tile height and 44 % in the maskable icon.

| Asset | Minimum digital | Minimum print |
|---|---|---|
| Horizontal lockup | 120 px wide (symbol ≈ 24 px tall) | 30 mm wide |
| Stacked lockup | 72 px wide | 18 mm wide |
| Symbol, standard cut | 32 px | 8 mm |
| Symbol, small cut (favicon) | 16 px | 4 mm |
| Wordmark alone | 88 px wide | 22 mm wide |

## 5. Colour palette

The palette is museum and archival: warm paper neutrals, a deep gallery-wall green, an ink near-black, and two restrained pigment accents.

**Alternatives considered.** Ultramarine and electric blues are the default SaaS signal and get lost among creative tools. Oxblood and carmine read as luxury or wine and clash with many paintings. Pure black and white felt clinical beside warm painted media. The plan's proposed museum-green direction held up best. Gallery Green recalls the deep green walls of historic painting galleries, sits comfortably beside most public-domain artwork, and is unusual in the category. Every proposed value from the master plan passed contrast validation and was kept. Two control-border tokens were added (see §10).

### Light theme (default)

| Role | Name | HEX | On background |
|---|---|---|---|
| Background | Vellum | `#FAF8F4` | — |
| Surface | Paper | `#FFFFFF` | — |
| Muted surface | Vellum deep | `#F2EEE6` | — |
| Primary text | Ink | `#23211F` | 15.1 : 1 |
| Muted text | Pumice | `#5F5952` | 6.5 : 1 |
| **Primary** (brand) | **Gallery Green** | `#284437` | 10.0 : 1 |
| Secondary | Slate | `#3F5365` | 7.5 : 1 |
| Accent | Sienna | `#8B512E` | 6.0 : 1 |
| Divider (decorative) | Rule | `#D9D2C5` | 1.4 : 1 (not for meaning) |
| Control border | Graphite rule | `#8C857A` | 3.4 : 1 |

### Dark theme

| Role | Name | HEX | On background |
|---|---|---|---|
| Background | Night | `#191B19` | — |
| Surface | Night surface | `#242722` | — |
| Primary text | Parchment | `#F5F1E9` | 15.4 : 1 |
| Muted text | Ash | `#BEB9AF` | 8.9 : 1 |
| **Primary** | **Gallery Green L** | `#A9C9B2` | 9.6 : 1 |
| Secondary | Slate L | `#B3C8DB` | 10.1 : 1 |
| Accent | Sienna L | `#E0A77E` | 8.3 : 1 |
| Divider (decorative) | Night rule | `#3A3E37` | 1.6 : 1 (not for meaning) |
| Control border | Night graphite | `#767C70` | 4.0 : 1 |

**Usage proportions.** Roughly 70 % neutrals, 20 % ink and text, 8 % Gallery Green, and 2 % Sienna. Sienna is a highlight (a rule, a status, a single emphasis) and never a large fill. Slate is for informational states and links in dense data.

**Reproduction.** RGB `#284437` = 40 / 68 / 55. The nearest-Pantone and CMYK values are deliberately not specified yet. Match them from a physical swatch book before the first print run and record the result here.

## 6. Typography

| Role | Family | Weights | License |
|---|---|---|---|
| Editorial, display, quotations | **Source Serif 4** (Adobe, Frank Grießhammer) | 400, 400 italic, 600 | SIL OFL 1.1 |
| Interface, metadata, citations | **Source Sans 3** (Adobe, Paul D. Hunt) | 400, 600 | SIL OFL 1.1 |

They are siblings in one superfamily: the same proportions, related details and extensive Latin coverage. Source Serif 4 has optical-size masters, so its display cut looks crisp at 48 px and its text cut stays sturdy at 16 px. Both are OFL. They can be bundled in the app, self-hosted, embedded in rendered images and redistributed with the code, and they are not "Reserved Font Name"-restricted for unmodified use. **Alternatives considered:** Newsreader (beautiful, but narrower weight and optical range), EB Garamond (too period-specific beside modern UI), Fraunces (expressive, but its "wonk" competes with artwork), and Inter (excellent UI sans, but a third family with no kinship to the serif).

**Hierarchy** (px size / line height):

| Token | Spec | Family |
|---|---|---|
| Display | 48 / 54, 600, tracking −0.5 % | Serif |
| Page title | 32 / 40, 600 | Serif |
| Section | 24 / 32, 600 | Sans |
| Body | 16 / 24, 400 | Sans |
| Supporting | 14 / 20, 400 | Sans |
| Quotation (UI) | 20 / 28, 400 italic | Serif |
| Eyebrow / label | 13 / 16, 600, uppercase, tracking +14 % | Sans |

**Fallback stacks.**
`"Source Serif 4", "Source Serif Pro", Georgia, "Times New Roman", serif` ·
`"Source Sans 3", "Source Sans Pro", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`

**Rules.** Use at most two families on any surface. Set quotations in the serif with real curly quotes (“ ”) and an em dash or "·" separator before attribution. Never fake bold or italic, and never letter-space lowercase body text. Logo lettering is outlined artwork, so never re-type the wordmark in a live font.

**Poster typography** is workspace-specific. Phase 5 templates may use these fonts or any licensed font a workspace registers, and the renderer must load only licensed local files (MASTER_PLAN §4).

## 7. Light and dark themes

- Light is the default. Dark follows `prefers-color-scheme` and a user toggle (`data-theme="dark"`).
- Swap logo files with the theme: `-light` on light surfaces and `-dark` on dark surfaces. Never put Gallery Green `#284437` on Night. That pairing is 1.6 : 1 and the mark disappears.
- Primary buttons use a Gallery Green fill with Vellum text in light mode (10.0 : 1), and a Gallery Green L fill with Night text in dark mode (9.6 : 1).
- In both themes surfaces are flat and paper-like, separated by 1 px rules rather than shadows. Elevation exists only for overlays (menus and dialogs), with one soft shadow `0 8px 24px rgb(0 0 0 / 0.12)` (dark: 0.4).
- Artwork is never tinted, recoloured or overlaid with brand colour in either theme.

## 8. Iconography and visual language

**Spacing.** 4 px base unit. Use the scale 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64. Component padding is usually 12–16 px and section rhythm 32–64 px.

**Layout and grid.** A 12-column grid with 24 px gutters on desktop, 4 columns with 16 px gutters below 640 px, and 24 px outer margins on mobile. Use generous margins, the way a printed page would, and asymmetric editorial layouts where content allows. Running text stays within 72 characters.

**Shape language.** Taken from the symbol: straight runs with softened corners, one consistent weight, and deliberate openings. Use radius 4 px for controls and chips (pill chips 999 px), 8 px for cards and dialogs, and 12 px for large media containers. Artwork thumbnails keep square corners, because paintings are not rounded. A frame-with-open-corner device can mark empty states and drop zones, but never as decoration around artwork.

**Iconography.** Use an outlined icon set with a 1.5 px stroke at 24 px, square caps, and mitre or round joins applied consistently. Lucide fits (ISC license, already standard with shadcn/ui). Icons are functional, not decorative. Never use sparkle, magic-wand, robot or brain icons for AI features. Label them by what they do ("Suggest themes", "Rank artwork").

**Image treatment.** Show artwork at its true aspect ratio with no filters, tints, vignettes or AI upscaling. Every artwork image carries its credit line (title, artist, date, institution, licence) in Supporting style. Crops in the UI preview the poster crop exactly, and rights status is shown next to the image, never hidden in a tooltip.

**Cards.** Paper surface, 1 px Rule border, 8 px radius, 16–24 px padding, no shadow. A quotation card shows the quote (serif italic), the citation (sans, muted) and status chips. Status chip colours: verified (Gallery Green), needs action (Sienna), review or info (Slate), failed (`#B3261E` light / `#F2B8B5` dark, both ≥ 4.5 : 1).

**Motion.** Quiet and functional: 120 ms for hover and press, 180 ms for panels and dialogs, easing `cubic-bezier(0.2, 0, 0, 1)`. Use fades and short slides of 8 px or less. No bouncing, parallax or looping animation. Respect `prefers-reduced-motion` by removing movement and keeping opacity changes. Signature motion (optional): the frame draws around from the opening, then the type line slides in from the left, in about 400 ms total. Use it for splash or empty states only.

**Editorial composition.** Treat each screen like a page. Set one clear focal point per view, align to a baseline rhythm in 8 px steps, put citations directly beneath what they cite, and leave deliberate negative space around artwork.

## 9. Logo misuse

![Logo misuse examples](../../assets/branding/previews/logo-misuse.png)

Do not:

- stretch, squash, skew, rotate or flip the mark;
- recolour it outside the four approved modes, close the open corner, or add, move or resize the type line;
- outline it, or add shadows, glows, gradients, bevels or textures;
- place it on low-contrast backgrounds or busy areas of a painting;
- rearrange, resize or re-space the symbol and wordmark, or retype the wordmark in a live font;
- crop the symbol or let it bleed off an edge, *except* in large brand-graphic compositions where it is used as a supergraphic and the full logo also appears;
- put the VerbumArt logo on a workspace's published posters unless that workspace explicitly opts in.

## 10. Accessibility

- **Contrast.** All text tokens meet WCAG 2.x AA (4.5 : 1) on their theme background and surface. The lowest are Sienna on Vellum at 6.0 : 1, and Ash on Night surface at 7.7 : 1. Most also meet AAA (7 : 1).
- **Non-text contrast.** Control borders (`#8C857A` light, `#767C70` dark) and focus indicators (Gallery Green and Gallery Green L, ≥ 9 : 1) meet the 3 : 1 minimum. Decorative dividers (`#D9D2C5`, `#3A3E37`) must never be the only way a boundary or state is shown.
- **Focus.** 2 px solid focus ring in `--va-focus`, offset by 2 px, on every interactive element. Never remove outlines without replacing them.
- **Colour is never the only signal.** Status chips always carry a text label, and rights or verification states carry words and icons.
- **Logo alt text.** Use `alt="VerbumArt"` when the logo is a link or the only brand name present. Use `alt=""` with `aria-hidden` when the visible text already says VerbumArt. The SVG masters include a `<title>`.
- **Motion and type.** Honour reduced motion, keep body text at 16 px or larger, and allow text to scale to 200 % without loss.

## 11. Asset directory

```text
assets/branding/
  logo/
    verbumart-{horizontal|stacked|symbol|wordmark}-{light|dark|black|white}.svg   16 SVG masters
    png/
      verbumart-{horizontal|stacked}-{light|dark}-{512|1200}.png                   transparent
      verbumart-symbol-{light|dark|black|white}-{256|512|1200}.png                 transparent
  icons/
    favicon.svg            small-size cut; switches colour with prefers-color-scheme
    favicon.ico            16 / 32 / 48 px
    favicon-16.png, favicon-32.png
    app-icon.svg           512 master, rounded tile (Vellum symbol on Gallery Green)
    apple-touch-icon.png   180 px, full-bleed square (iOS applies its own mask)
    icon-192.png, icon-512.png   PWA / Android
    icon-maskable-512.png  symbol within the maskable safe zone
  social/
    github-social-preview.png / .svg   1280 × 640
    og-image.png / .svg                1200 × 630
  tokens/
    verbumart-tokens.css   CSS custom properties for colour, type, space, radius and motion
  previews/
    brand-board.png        identity overview
    logo-concepts.png      the three explored directions (greyscale)
    logo-tests.png         scale ladder, pixel, background, treatment and shelf tests
    logo-misuse.png
    concepts/              concept A–C study SVGs; b-*-v1 = first B study (exploration record, not for use)
```

The naming follows the master plan convention `verbumart-{lockup}-{mode}.{ext}`, where `light` and `dark` name the background each file is made for. Phase 0 suggested names map as follows: primary → `horizontal`, secondary → `stacked`, symbol → `symbol`, light/dark/monochrome → the modes above.

**Licences and provenance.** The logo geometry is original work drawn for VerbumArt. The wordmark outlines derive from Source Sans 3 SemiBold (SIL OFL 1.1). The OFL permits use in logos and the outlines carry no font-software restriction. No font files are committed in Phase 0. No third-party images, icons or stock assets are used in any brand file. Project licensing for these assets is to be formalised with the code licence in Phase 11 (MASTER_PLAN §10).

## 12. Application integration

For Phase 1 (Next.js App Router):

1. **Copy, don't fork.** Copy the masters into `public/brand/` and keep `assets/branding/` as the single source. If a file changes, re-copy it rather than editing the copy.
2. **App Router metadata files.** Place `icons/favicon.ico` at `app/favicon.ico`, `icons/favicon.svg` at `app/icon.svg`, and `icons/apple-touch-icon.png` at `app/apple-icon.png`. Use `social/og-image.png` as `app/opengraph-image.png` (alt text: "VerbumArt — Verified words, composed with art."). Next.js generates the `<link>` and meta tags from these.
3. **Web manifest.** Reference `icon-192.png`, `icon-512.png` and `icon-maskable-512.png` (`"purpose": "maskable"`), with `theme_color` `#284437` and `background_color` `#FAF8F4`.
4. **Fonts.** Load them with `next/font/google` (`Source_Serif_4`, `Source_Sans_3`, subsets `latin`, `display: "swap"`) or self-host via `@fontsource`. Both are OFL. Expose them as `--va-font-serif` and `--va-font-sans`.
5. **Tokens.** Import `verbumart-tokens.css` in the root layout and map Tailwind and shadcn/ui semantic colours to it: `background`, `card`, `foreground`, `muted-foreground`, `primary`, `primary-foreground`, `secondary`, `accent`, `border`, `input` (control border) and `ring` (focus). `--radius` is 0.5rem.
6. **Logo component.** Inline the SVG, or use `next/image` with `unoptimized` for SVG. Choose the light or dark file by theme, with `alt="VerbumArt"`.
7. **The worker does not use platform branding on posters.** Posters read the workspace's `branding_configs` revision. The platform logo, palette and fonts are UI defaults only.

## 13. Platform identity vs workspace identity

| | VerbumArt platform | A workspace (e.g. The Bruised Pilgrim) |
|---|---|---|
| Where it appears | Repository, docs, app shell, sign-in, emails from the platform | That workspace's posters, captions, watermark, Page |
| Defined by | This document | `branding_configs` revisions (palette, fonts, logo, watermark) |
| Example palette | Gallery Green, Vellum, Ink | Pilot config: ink `#201D18`, paper `#F3ECDD` (MASTER_PLAN §7) |

The Bruised Pilgrim's name, watermark and pilot colours are **not** VerbumArt brand assets and must not appear in platform marketing as if they were. Inside the app, a workspace's own logo may appear in its workspace switcher and settings. The platform logo stays in the global header.

## 14. Messaging

**Tagline review.** "Create. Curate. Publish. Automatically." is energetic but has two problems. The verbs fit any social scheduler, and "Automatically" overstates the product: its defaults are manual approval, hard quality gates, and the rule that a missed issue beats a bad post. It also leaves out the two things that make VerbumArt different, verification and art.

**Selected tagline:** **Verified words, composed with art.**
It names the evidence ("verified"), the material ("words", "art") and the craft ("composed", which in typesetting means setting type and in painting means arranging a picture). "Create. Curate. Publish." stays available as a workflow line in product copy, without "Automatically".

**Positioning (one sentence).** VerbumArt is the open-source studio for publishers who want every quotation they share to be verified, rights-cleared and set against art that fits.

**Short description.** VerbumArt turns verified quotations into composed social posters. It checks the words and the source edition, ranks public-domain artwork with traceable rights, sets the text with deterministic typography, and publishes on your workspace's schedule and approval rules.

**Personality.** A learned editor with a designer's eye and an engineer's discipline: knowledgeable without being academic, exacting without being fussy, quietly confident.

**Voice and tone.**

- Plain and specific. Say what happens: "Ranks artwork by relevance and rights", not "AI-powered magic".
- Calm about automation. Describe capabilities and their limits honestly, and never promise outcomes the gates might refuse.
- Respectful of sources. Credit authors, editions, institutions and artists by name.
- Warm in onboarding, precise in errors ("No eligible artwork passed the crop threshold (65). Try a second query or choose manually.").

**Audience.** Independent curators and editors running themed publishing pages, cultural and community publishers (churches, libraries, literary societies, small museums), and developers or operators who self-host and extend the pipeline with new providers.

**Brand principles.**

1. **Cite everything.** A quotation without a source is a draft.
2. **Rights before beauty.** No artwork is used until its reuse is proven.
3. **The art leads.** The platform frames the work and never competes with it.
4. **Humans hold the pen.** Automation drafts and checks, while people set the policy and approve.
5. **Open by design.** Replaceable adapters, documented contracts and a community-owned roadmap.

## 15. Concept exploration record

![Logo concepts](../../assets/branding/previews/logo-concepts.png)

**Process** (logo-design skill: discovery → research → concepts → black-first SVG builds → test loops → selection):

**Word map.** *word, verse, citation, edition, margin, page, letter, type, ink* × *canvas, panel, frame, painting, museum, gallery, easel, composition* × *precision, pipeline, grid*. The intersections that held: a letter inside a canvas, a page margin, a frame corner, a line of type set in a picture.

**Longlist (11 one-line concepts).** (1) Serif wordmark with an inscriptional interpunct; (2) a V built from a page's margin canon; (3) an open canvas holding a typeset line; (4) a quotation mark built from frame corners; (5) a V from two mitred frame corners; (6) a diptych whose gap forms a V; (7) a VA ligature as a diamond; (8) a frame with a quote mark cut out; (9) a golden-section rectangle with a text line; (10) a printer's-colophon roundel with a V; (11) a V cut through a painting panel. Shortlisted: 1, 3 and 6 (6 revised into 11). Concepts 4 and 8 were dropped as quotation-mark clichés, 7 was dropped because it reads as a generic diamond, and 10 was dropped as too heraldic for a software product.

| | Concept | Idea | Score / 25 | Outcome |
|---|---|---|---|---|
| **A** · Classical Editorial | *Interpunct* | An inscriptional V paired with the triangular word divider of Roman inscriptions | 15 | Refined and literate, but the V is a font glyph rather than an ownable drawing, the interpunct disappears below 32 px, and serif-V marks are common in publishing. |
| **B** · Modern Artistic Technology | *Open Canvas* | A canvas open at one corner, holding a typeset line | 15 → refined | **Selected by the maintainer.** The first study had two flaws: its dot and bar read as a **face** at small sizes, and its wide opening read as a "G". Both were fixed in refinement (below). |
| **C** · Art & Typography Fusion | *Opened Canvas* | A Roman V cut through a painting panel | 23 | Highest initial score and recommended first. Kept as a documented alternative in `previews/concepts/`. |

Scoring criteria (1–5 each, equal weights): idea clarity, distinction, relevance, simplicity and 16 px legibility. The initial scores were A 4/2/3/4/2, B 3/2/3/4/3 and C 5/4/5/5/4.

**Refinement passes on B.**

1. *v1 (concept study)*: a rounded frame open from mid-top to mid-right, a bar, and a small "artwork" square inside the corner. At small sizes the square and bar formed **eyes and a mouth**.
2. *v2*: dropped the square, then tried two type lines, a line escaping through the opening, and a lifted corner tile. Every version with a long opening read as a **G** or an **E**. The two-line version also collapsed at 16 px.
3. *v3 (final)*: the opening was reduced to the corner itself, 48 units from the corner along each edge. The line was set one weight in from the inner margins and ends on the opening's axis. Every element shares the 24-unit weight. This removed both unintended readings. A heavier 32-unit small cut was drawn for 16–24 px.

**What B's selection changes.** Distinction is B's main risk. Rounded open frames are a common interface motif, so the identity leans on the strict proportions, the line-meets-opening rule, Gallery Green and the editorial serif around it. Keep these consistent rather than adding decoration.

**Similarity check (preliminary).** A web search for "VerbumArt" and "Verbum Art" found no identical name in the software or poster space. It did find nearby marks: **ARTVERBIUM** (a US trademark for marketing and brand services in the art and cultural sectors), **VERUS ART** (art reproductions) and unrelated "Verbum" businesses. The logo-design library search found no close visual match for the final mark, though open-frame and caption motifs are common in interface iconography. **This is not clearance.** A professional trademark search (USPTO, EUIPO, IPOPHL) and a reverse-image search are recommended before any commercial registration.

## 16. Quality assurance record and open items

**Checks run (10 Dec 2026, final Open Canvas assets):**

- `svg_audit.py`: symbol 100/100, favicon 99/100, app icon 100/100. Lockups scored 90/100. The only warnings are near-miss angles on the diagonals of the V and A in the Source Sans glyph outlines, which are the typeface's own design and expected for type.
- All 20 production SVGs and the concept studies parse as XML and have correct `viewBox` dimensions. The production files contain no `<text>`, rasters, filters, masks, gradients or strokes. The only stroke is in the B v1 study.
- The scale ladder at 16–256 px, the pixel test at 16/32/48 px on white and near-black, the squint test, one-colour, reversed, mirrored and rotated views, app-icon, browser-tab, header and avatar contexts, and the shelf test against four exemplary library marks are recorded in `previews/logo-tests.png`. The standard cut softens at 16 px, so the small cut is used for every favicon raster.
- Rasters were opened and checked at their exact sizes. `favicon.ico` contains 16/32/48.
- Contrast was computed for every semantic token pair (§5, §10).
- The font licences were verified: Source Serif 4 and Source Sans 3 are SIL OFL 1.1 (Adobe), per the package licence files.

**Open items:**

- [x] Maintainer selected the concept (Open Canvas, 10 Dec 2026).
- [ ] Professional trademark and reverse-image search before commercial registration. Rounded open-frame marks are common, so check the symbol as well as the name.
- [ ] Match Pantone and CMYK values against a physical swatch before print.
- [x] Phase 1 wires the favicon, app icons, OG image, fonts and tokens into the Next.js app (§12). `pnpm brand:sync` copies the masters and `pnpm brand:check` (run in CI) fails if a served copy drifts from its master. The token stylesheet is imported directly from `assets/branding/tokens/`.
- [ ] The README now uses the new tagline. MASTER_PLAN.md keeps its header line "Create. Curate. Publish. Automatically." until the maintainer adopts the change.
