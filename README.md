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

VerbumArt is in early development. Phase 0 (brand identity) and Phase 1 (application foundation) are complete, and the shell is live at [verbumart.vercel.app](https://verbumart.vercel.app). See the [master plan](MASTER_PLAN.md) for the roadmap and [contributor instructions](AGENTS.md) for working rules.

**What works today:**

- A Next.js web shell with the VerbumArt identity: a public landing page, accessible light and dark themes that follow the system or a manual choice, responsive layout down to 375 px, and branded not-found and error pages.
- Health endpoints: `GET /api/v1/health/live` and `GET /api/v1/health/ready`. Readiness probes the Supabase database with a 2-second timeout and returns 503 when it cannot reach it.
- Environment validation when the server starts. Misconfiguration fails fast, including crossed Vercel environment mappings and secret keys placed in browser-visible variables.
- Local Supabase configuration with a first migration (the readiness probe function).
- CI on GitHub Actions: lint, typecheck, unit tests, production build, browser smoke and accessibility checks, and a database job that resets a local Supabase and checks readiness against it.

**Not built yet:** sign-in, workspaces and everything in the editorial pipeline below. The landing page says so.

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
| Data and identity | Supabase PostgreSQL, Auth, Storage, Row Level Security and Cron | Staging and production projects with the first migration; Auth and data from Phase 2 |
| Worker and rendering | GitHub Actions initially, Playwright with HTML/CSS, optional Pillow and Docker | Planned |
| Editorial intelligence | Pluggable AI and museum data adapters, optional OpenCLIP | Planned |
| Publishing | Facebook Graph API for Pages | Planned |

## Roadmap

| Phases | Milestone | Status |
|---|---|---|
| 0 | Brand identity, logo assets and design guidelines | Done (trademark search open) |
| 1 | Application foundation | Done, deployed to Vercel with staging and production databases |
| 2 | Authentication and workspaces | Next |
| 3–6 | Quote verification, artwork matching, poster rendering and quality assurance | Planned |
| 7–9 | Dashboard, Facebook publishing and autonomous scheduling | Planned |
| 10–11 | Testing, security, optimization and open-source release | Planned |

The project is designed for contributors to add quotation providers, museum adapters, templates and social destinations. Source access, content rights and platform permissions must be verified before live use. Project licensing and third-party asset terms will be formalized for release. See the [master plan](MASTER_PLAN.md) for implementation contracts, dependencies and acceptance criteria.
