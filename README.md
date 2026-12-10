# VerbumArt

**Create. Curate. Publish. Automatically.**

VerbumArt is an open-source project for turning verified quotations into artwork-led social posters. It is designed for editors and community publishers who want a repeatable workflow with reliable citations, meaningful image selection and control over what gets published.

## Project status

VerbumArt is in architectural planning. This repository contains the [master plan](MASTER_PLAN.md) and [contributor instructions](AGENTS.md). Application features and integrations described below are planned. The first implementation phase will establish the product identity and design system.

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
