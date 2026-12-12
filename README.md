<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/branding/logo/verbumart-horizontal-dark.svg">
    <img src="assets/branding/logo/verbumart-horizontal-light.svg" alt="VerbumArt" width="360">
  </picture>
</p>

<p align="center"><em>Verified words, composed with art.</em></p>

# VerbumArt

VerbumArt is an open-source project for turning verified quotations into artwork-led social posters. It is designed for editors and community publishers who want a repeatable workflow with reliable citations, meaningful image selection and control over what gets published.

## Project status

VerbumArt is in early development. Phases 0 to 6 (brand identity through the quality engine) are complete and deployed, and Phase 7 (the content management dashboard) is being rolled out. The app is deployed at [verbumart.vercel.app](https://verbumart.vercel.app). See the [master plan](MASTER_PLAN.md) for the roadmap and [contributor instructions](AGENTS.md) for working rules.

**What works today:**

- **Accounts.** Sign up with email and password (12 characters or more), confirm by email, sign in, reset your password, and sign out.
- **Workspaces.** Create one per publication, switch between them, rename it, set its time zone, and delete it (owners only, after signing in again).
- **Roles.** Viewer, editor, admin and owner, plus a separate publishing grant for editors. Admins manage viewers and editors, owners manage everyone, and a workspace always keeps at least one owner.
- **Invitations.** Admins create a one-time link for a specific email address and share it themselves. It expires after 7 days.
- **Poster branding.** Branding is saved as revisions (colours, fonts, watermark and an optional logo), and an admin chooses which revision is active. Logos must be PNG, JPEG or WebP up to 2 MB, and are checked before use.
- **Quotations.** Add quotations with their citation and where you found them, then verify each one against a named edition. The app compares your excerpt with the quotation and decides whether it's exact, edited or a paraphrase. Only exact quotations with reuse cleared, a page or section, a known edition and a confirmed author are eligible for posters, and every other quotation shows why it isn't. Edits create new revisions that keep the earlier evidence. Duplicates and near duplicates are flagged.
- **Sources.** Record what each source permits. Automated discovery is refused until permission is recorded; the Puritan Paperbacks source stays manual-only for now.
- **Artwork.** For an eligible quotation, **Find artwork** searches the Art Institute of Chicago (public domain) and the Cleveland Museum of Art (CC0). It ranks candidates by meaning, context, crop, quality and freshness, and shows each image with its credit, rights evidence and why it was chosen. Artwork without documented reuse rights is never scored. The ranking is still being calibrated; see the master plan, Phase 4.
- **Poster engine.** A deterministic renderer (`workers/`, `pnpm render:poster`) composes 1080 × 1080 PNG posters. It sets typography to fit, never truncates (overlong text goes to review), keeps text contrast at 4.5:1 or better, flags missing glyphs and excessive upscaling, makes no network requests, and writes a manifest describing every decision. CI checks that renders in the pinned Playwright image produce identical pixels. Rendering posters from inside the app arrives with the background worker (Phase 9).
- **Quality gates.** Every poster is checked before it can be approved:
  - its exact rendered words and attribution, fit, bounds, collisions, glyphs, contrast and upscaling;
  - whether the quotation and the artwork rights are still eligible;
  - duplicates and artwork reuse at the destination.

  Hard failures block approval and no one can override them. Fixable layout problems get at most two automatic re-renders. Soft concerns need an editor's written reason to clear.
- **Dashboard.** Studio pairs an eligible quotation with rights-cleared artwork, a template and a crop focus, and queues a render. Posters, a preview and editor (quality report, flag resolution, re-render), a publishing queue, a calendar of upcoming slots and a history page complete the workspace. Render status updates live. Publishing stays off until Phase 8, and every publishing view says so. Renders run with the local worker (`pnpm worker:posters`) in development and CI; production rendering waits for the Phase 9 worker broker.
- **Account.** Sign out on every device and download your profile and memberships as JSON.
- **REST API.** The same actions are available under `/api/v1`, plus health endpoints.
- **Isolation.** The database enforces every rule with row-level security, so a workspace's data is invisible to non-members through the app, the API or direct database access.

**Not built yet:** automated quotation discovery, production poster rendering and account deletion (all need the background worker broker), publishing and scheduling (Phases 8 and 9).

## Brand

Phase 0 established the platform identity: the *Open Canvas* symbol (a canvas left open at one corner, holding a single typeset line), the colour and type system, and production logo, icon and social assets. See the [brand guidelines](docs/branding/BRAND_GUIDELINES.md) and [`assets/branding/`](assets/branding/). Workspace posters use their own branding, so the pilot workspace's identity is separate from VerbumArt's.

## Local development

### Prerequisites

- Node.js 24 (see `.nvmrc`). CI and Vercel use the same major version.
- pnpm 12 (the exact version is pinned in `package.json` under `packageManager`; `corepack enable` selects it).
- Docker, only if you want a local Supabase database. The Supabase CLI is installed as a dev dependency.

### Set up

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev                       # http://localhost:3000
```

The shell runs without a database. In that case `/api/v1/health/ready` reports `not_configured` with status 503.

To run with a local database:

```sh
pnpm db:start                  # starts Supabase in Docker
pnpm db:status                 # copy "API URL" and "Publishable key" into .env.local
pnpm db:reset                  # reapplies supabase/migrations and supabase/seed.sql
```

The local seed is generated from [`profiles/the-bruised-pilgrim/workspace.yaml`](profiles/the-bruised-pilgrim/workspace.yaml) (`pnpm seed:generate`). It creates the pilot workspace with publishing disabled and a local-only owner account: `pilot-owner@verbumart.local` / `verbumart-local-only`. Seeds never run against hosted projects. Locally, sign-ups don't need email confirmation.

### Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Start the development server |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm lint` | ESLint, zero warnings allowed |
| `pnpm typecheck` | Generate route types and run `tsc` in strict mode |
| `pnpm format` / `pnpm format:check` | Prettier |
| `pnpm test` | Vitest unit tests (`tests/unit/`) |
| `pnpm test:e2e` | Playwright browser smoke and accessibility tests against a production build (`tests/e2e/`). Run `pnpm build` and `pnpm exec playwright install chromium` first |
| `pnpm brand:sync` / `pnpm brand:check` | Copy brand masters into `app/` and `public/brand/`, or fail if a copy has drifted |
| `pnpm db:start` / `db:stop` / `db:reset` / `db:status` | Local Supabase via the CLI |
| `pnpm db:test` / `pnpm db:lint` | pgTAP database tests (`supabase/tests/database/`) and function linting against the local database |
| `pnpm db:types` | Regenerate `lib/supabase/database.types.ts` from the local schema (CI fails if it is stale) |
| `pnpm test:integration` | Data API isolation tests against a running local Supabase (`INTEGRATION=1`) |
| `pnpm seed:generate` | Rebuild `supabase/seed.sql` from the pilot workspace profile |
| `pnpm test:render` | Renderer fixtures (needs Playwright Chromium); golden hashes are enforced in CI's pinned image |
| `pnpm render:poster <job.json> <out-dir>` | Render one poster offline from a job file |
| `pnpm worker:posters [--max N]` | Drain queued Studio renders against a local Supabase (needs `SUPABASE_SECRET_KEY`; refuses non-local databases) |
| `pnpm check` | Brand check, format check, lint, typecheck, unit tests and build in one go |

### Environment variables

All are validated by [`lib/env/schema.ts`](lib/env/schema.ts) when the server starts. See [`.env.example`](.env.example).

| Variable | Required | Notes |
|---|---|---|
| `VERBUMART_ENV` | No (defaults to `local`) | `local`, `test`, `preview` or `production`. On Vercel it must match `VERCEL_ENV` |
| `NEXT_PUBLIC_SITE_URL` | No | Canonical origin for metadata |
| `NEXT_PUBLIC_SUPABASE_URL` | In `preview` and `production` (https) | Set together with the key |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | In `preview` and `production` | Publishable or anon key only. Secret and service-role keys are rejected |

Phase 1 needs no server secrets. Never commit `.env.local` or any real key.

## Deployment

- **Vercel** project `verbumart`, connected to this repository. Pushes to `main` deploy production at <https://verbumart.vercel.app>. Other branches get preview deployments, protected by Vercel Authentication (use `vercel curl <url>` to call them from the CLI).
- **Supabase** through the Vercel Marketplace integration, in Singapore (`ap-southeast-1`, next to the `sin1` functions): `verbumart-staging` serves Preview and Development, and `verbumart-production` serves Production. The integration manages the Supabase variables in each Vercel environment. `VERBUMART_ENV` is set per environment by hand.
- **Migrations** are applied explicitly, staging first:

  ```sh
  vercel env pull /path/outside/repo/.env.staging --environment=preview
  supabase db push --remote="<POSTGRES_URL_NON_POOLING from that file>" --dry-run   # review
  supabase db push --remote="<POSTGRES_URL_NON_POOLING from that file>"
  # repeat with --environment=production, then delete the pulled files
  ```

- **Smoke check:** `curl https://verbumart.vercel.app/api/v1/health/ready` should return `{"status":"ok","checks":{"database":"ok"}}`.
- **Auth settings per hosted project** (Supabase dashboard, Authentication): set the Site URL to the deployment, add `<site>/**` to the redirect URLs (staging also needs the preview pattern `https://verbumart-*-jervilangelo.vercel.app/**`), and set the minimum password length to 12. Email links return through `/api/v1/auth/callback`. Supabase's built-in email is rate-limited; configure custom SMTP for regular use.

## Planned workflow

1. Discover quotes from configured sources and verify the words, attribution and edition.
2. Interpret the quote and rank relevant, rights-cleared artwork with traceable provenance.
3. Apply workspace branding and deterministic typography to render a shareable PNG.
4. Check the quotation, layout, artwork rights and publishing history.
5. Prepare a caption and publish to a Facebook Page when the workspace policy permits.

Workspaces will define their own providers, topics, typography, templates, schedule and approval policy. Planned modes include dry runs, manual approval, autonomy within quality gates and draft batch generation.

## Pilot workspace

[The Bruised Pilgrim](https://www.facebook.com/thebruisedpilgrim) is the pilot workspace. It targets one curated poster per day at 07:00 Asia/Manila, with Facebook Pages as the first publishing integration and [Puritan Paperbacks](https://puritanpaperbacks.com/) as a proposed discovery source pending permission verification. Other workspaces can use different sources, branding and content.

## Stack

| Area | Technology | Status |
|---|---|---|
| Web | Next.js 16 (App Router), TypeScript (strict), Tailwind CSS 4, shadcn/ui, Vercel | In use |
| Data and identity | Supabase PostgreSQL, Auth, Storage, Row Level Security and Cron | Auth, workspaces, roles, branding and private storage; Cron from Phase 9 |
| Worker and rendering | GitHub Actions initially, Playwright with HTML/CSS, optional Pillow and Docker | Planned |
| Editorial intelligence | Pluggable AI and museum data adapters, optional OpenCLIP | Planned |
| Publishing | Facebook Graph API for Pages | Planned |

## Roadmap

| Phases | Milestone | Status |
|---|---|---|
| 0 | Brand identity, logo assets and design guidelines | Done (trademark search open) |
| 1 | Application foundation | Done, deployed to Vercel with staging and production databases |
| 2 | Authentication and workspaces | Done, deployed |
| 3 | Quotation research and verification | Done, deployed |
| 4 | Artwork intelligence | Deployed; calibration under review |
| 5 | Poster generation engine | Deployed; in-app rendering waits for the worker |
| 6 | Quality assurance | Done, deployed |
| 7 | Content management dashboard | Built; rollout in progress |
| 8–9 | Facebook publishing and autonomous scheduling | Planned |
| 10–11 | Testing, security, optimization and open-source release | Planned |

The project is designed for contributors to add quotation providers, museum adapters, templates and social destinations. Source access, content rights and platform permissions must be verified before live use. Project licensing and third-party asset terms will be formalized for release. See the [master plan](MASTER_PLAN.md) for implementation contracts, dependencies and acceptance criteria.
