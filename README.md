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

VerbumArt is in architectural planning. This repository contains the [master plan](MASTER_PLAN.md), [contributor instructions](AGENTS.md) and the Phase 0 brand identity. Application features and integrations described below are planned.

## Brand

Phase 0 established the platform identity: the *Open Canvas* symbol (a canvas left open at one corner, holding a single typeset line), the colour and type system, and production logo, icon and social assets. See the [brand guidelines](docs/branding/BRAND_GUIDELINES.md) and [`assets/branding/`](assets/branding/). Workspace posters use their own branding, so the pilot workspace's identity is separate from VerbumArt's.

## Planned workflow

1. Discover quotes from configured sources and verify the words, attribution and edition.
2. Interpret the quote and rank relevant, rights-cleared artwork with traceable provenance.
3. Apply workspace branding and deterministic typography to render a shareable PNG.
4. Check the quotation, layout, artwork rights and publishing history.
5. Prepare a caption and publish to a Facebook Page when the workspace policy permits.

Workspaces will define their own providers, topics, typography, templates, schedule and approval policy. Planned modes include dry runs, manual approval, autonomy within quality gates and draft batch generation.

## Pilot workspace

[The Bruised Pilgrim](https://www.facebook.com/thebruisedpilgrim) is the pilot workspace. It targets one curated poster per day at 07:00 Asia/Manila, with Facebook Pages as the first publishing integration and [Puritan Paperbacks](https://puritanpaperbacks.com/) as a proposed discovery source pending permission verification. Other workspaces can use different sources, branding and content.

## Planned stack

| Area | Technology |
|---|---|
| Web | Next.js, TypeScript, Tailwind CSS, shadcn/ui, Vercel |
| Data and identity | Supabase PostgreSQL, Auth, Storage, Row Level Security and Cron |
| Worker and rendering | GitHub Actions initially, Playwright with HTML/CSS, optional Pillow and Docker |
| Editorial intelligence | Pluggable AI and museum data adapters, optional OpenCLIP |
| Publishing | Facebook Graph API for Pages |

## Roadmap

| Phases | Milestone |
|---|---|
| 0 | Brand identity, logo assets and design guidelines |
| 1–2 | Application foundation, authentication and workspaces |
| 3–6 | Quote verification, artwork matching, poster rendering and quality assurance |
| 7–9 | Dashboard, Facebook publishing and autonomous scheduling |
| 10–11 | Testing, security, optimization and open-source release |

The project is designed for contributors to add quotation providers, museum adapters, templates and social destinations. Source access, content rights and platform permissions must be verified before live use. Project licensing and third-party asset terms will be formalized for release. See the [master plan](MASTER_PLAN.md) for implementation contracts, dependencies and acceptance criteria.
