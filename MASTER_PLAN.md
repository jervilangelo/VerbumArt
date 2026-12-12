# VerbumArt master plan

**Create. Curate. Publish. Automatically.**
Architecture baseline · 10 December 2026 · Updated 11 December 2026 · Current phase: 7 (Phases 0–3 and 6 complete; Phase 4 deployed, calibration pending; Phase 5 deployed, live rendering waits for Phase 9; see §11)

## 1. Product and decision status

VerbumArt is an open-source quotation-to-poster pipeline for editors, cultural and community publishers, and developers who need consistent, traceable social content. It discovers quotations, verifies their text and attribution, pairs them with contextually meaningful reusable artwork, renders editable template-based compositions, and publishes under workspace policy. The pilot is [The Bruised Pilgrim](https://www.facebook.com/thebruisedpilgrim), targeting one verified 1080 × 1080 PNG daily at 07:00 Asia/Manila. [Puritan Paperbacks](https://puritanpaperbacks.com/) is its proposed discovery source. A missed issue is preferable to a bad post.

| Status | Decisions |
|---|---|
| Confirmed | Vercel and Supabase, replaceable GitHub Actions worker, deterministic typography, traceable quotation and image rights, Facebook Pages first, Phase 0 branding first, tenant-neutral engine |
| Proposed baseline | App Router and TypeScript, Tailwind and shadcn/ui, Zod boundary schemas, PostgreSQL queue and versioned manifests, Art Institute of Chicago first, provider-neutral AI, worker-rendered previews, human approval before pilot autonomy |
| External gates | Discovery access and editorial reuse permission, original editions, workspace poster references, Meta app and Page authorization, hosting eligibility and quotas, font and artwork rights |
| Open risks | Runner latency, ambiguous Facebook results, sparse relevant licensed artwork, edition ambiguity. See §§4, 6 and 10 for fallbacks and release gates. |

## 2. System and deployment

```mermaid
flowchart LR
  E[Editors and owners] -->|HTTPS| V[VerbumArt on Vercel]
  V --> S[Supabase Auth, Postgres and Storage]
  S <-->|Leased tasks and artifacts| W[GitHub Actions worker]
  W --> Q[Permitted quotation sources and original editions]
  W --> M[Museum and Commons APIs]
  W --> I[Configured AI provider]
  B[Facebook Page administrator] -->|OAuth consent| F[Meta Graph API]
  V -->|OAuth exchange| F
  W -->|Approved Page publication| F
```

```mermaid
flowchart TD
  UI[App Router pages and shadcn components] --> API[Route Handlers and server data services]
  API -->|User JWT and RLS| DB[(Postgres)]
  API -->|Short lived signed access| ST[(Private Storage)]
  CR[Supabase Cron] -->|Insert due slots and jobs| DB
  GH[Actions dispatch or scheduled drain] --> WK[TypeScript worker runner]
  WK -->|Scoped claim, heartbeat and completion RPCs| DB
  WK --> AD[Quote, artwork, AI and publication adapters]
  WK --> R[Playwright Chromium renderer]
  R -->|Immutable output and manifest| ST
  ALT[Optional Docker worker or OpenCLIP compute] -.-> WK
```

- **Vercel:** Next.js Node runtime for SSR, cookie session refresh, validated REST, OAuth exchange, small bounded DB calls and signing. Reads target p95 under 500 ms for warm authenticated requests in-region, excluding external services. Mutations return 202 for heavy work. Private responses use no-store. No Chromium, Pillow, model inference or long polling in request handlers.
- **Supabase:** Auth is identity authority. PostgreSQL is the source of truth for transactions, policy, schedule and audit. Cron enqueues. Private Storage holds binaries. Separate private schema holds queue internals, credential references and encrypted token envelopes. Generate TypeScript database types from migrations.
- **Workers:** A portable Node CLI accepts a bounded drain duration and a credential scoped to a deployment. Linux Chromium runs with pinned Playwright and browser versions. Pillow runs only when measured image operation needs justify a pinned Python dependency. OpenCLIP is an optional versioned embedding adapter on CPU or external compute. Workers call providers through timeout-bound interfaces.
- **Environments:** Local uses Supabase CLI/Docker, local Next.js, seeded fixtures and fake publisher. Vercel previews use staging Supabase and test fixtures plus an isolated Meta test Page where needed. Production has separate Supabase, secrets, OAuth callbacks, storage, and publisher allowlists. Keep Vercel functions near the DB. Phase 1 pins a supported Node LTS common to Vercel and Playwright, pnpm and a lockfile. Use `vercel link`, `vercel env pull`, `supabase init`, `supabase start`, `supabase db reset`, `supabase link` and reviewed `supabase db push`. Link environments explicitly and use additive migrations before app rollout, destructive cleanup in a subsequent release. Roll back code, disable publishing, and forward-fix schema unless a tested restore is necessary. Back up DB and objects separately and rehearse restore. [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [Supabase SSR Auth](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [Playwright CI](https://playwright.dev/docs/ci)

```mermaid
sequenceDiagram
  participant Browser
  participant App as Next.js
  participant Auth as Supabase Auth
  participant DB as Postgres
  Browser->>App: Sign in or return with PKCE code
  App->>Auth: Authenticate or exchange code
  Auth-->>App: Session
  App-->>Browser: Secure session cookies
  Browser->>App: Read or mutate workspace
  App->>Auth: Validate signed claims or fresh identity
  App->>DB: User-scoped query or transactional RPC
  DB->>DB: Enforce membership, role and tenant keys
  DB-->>App: Authorized projection
  App-->>Browser: Data or scoped error
```

Refresh cookies using the framework-compatible SSR proxy. Validate session and membership on protected handlers and enforce RLS beneath them. Require fresh verified identity for ownership, credential and deletion actions. Cookie mutations check same-origin and CSRF tokens where applicable. Validate redirect targets against local routes. The selected workspace is a navigation preference. Request authorization derives from current database membership.

## 3. Production capabilities and contracts

Use typed functions in the worker, with one durable job per stage when external I/O or replay matters. Implement later Codex skill guides under `.agents/skills/<name>/SKILL.md` with fixtures, decision criteria and invocation examples. Codex helps developers or operators. Deployed automation uses the worker and configured APIs independently.

```mermaid
flowchart LR
  A[Discover] --> B[Verify and check history]
  B --> C[Interpret and curate]
  C --> D[Render]
  D --> E[Quality gates]
  E -->|Bounded revision| D
  E -->|Pass| F[Caption and publication draft]
  F --> G{Workspace policy}
  G -->|Review required| H[Approval of exact revision]
  H --> I[Ready and due]
  G -->|Autonomous and eligible| I
  I --> J[Send and reconcile]
  B -->|Insufficient evidence| K[Skip or review]
  C -->|No eligible match| K
  E -->|Exhausted| K
  G -->|Dry run or batch| L[Store results without send]
```

Each invocation consumes `{schemaVersion:1, workspaceId:uuid, runId:uuid, jobId:uuid, inputRevision:uuid, policyVersion:int, deadlineAt:ISOInstant}` plus the typed inputs below. Output is `{status:"ok"|"review"|"skip"|"retry"|"fail", code:string, outputRef?:uuid, evidenceRefs:uuid[], usage:{requests:int,inputTokens:int,outputTokens:int,bytes:int,durationMs:int}}`. Validate at ingest and persist outputs before enqueueing successors in one DB transaction. Store input IDs, attempt, provider/model/template versions and structured reason codes in the audit trail. Provider cursors are opaque. Shared state consists of immutable revisions, evidence and workspace policy snapshots.

| Capability | Input → output | Contract |
|---|---|---|
| `quote-researcher` | source IDs, topics, cursor, count → quote candidates and next cursor | `QuoteProvider.discover(query,signal)` emits raw text, claimed author/work/edition/locator, source URL, retrieval time and external key. Manual import and fixture providers implement the same contract. |
| `quote-verifier` | quote ID, candidate edition references → verification ID | Record exact excerpt comparison, original/translation, evidence locator, confidence rationale, reviewer and independent rights decision. |
| `artwork-curator` | verified quotation ID, brand policy, search budget → ranked match IDs | `ArtworkProvider.search`, `get`, `normalizeRights`. Produce typed themes, motifs and evidence-backed rankings with crop suggestions. |
| `poster-designer` | quote and match IDs, branding and template revisions, crop and text settings → poster ID | Renderer emits PNG, checksum, dimensions, geometry and text manifest, renderer version and asset revisions. |
| `quality-control` | poster ID, evidence IDs, history → gate result | Persist measurements, structured hard failures, review flags and retry eligibility for exact render revision. |
| `social-publisher` | approved poster, caption, connection, due window → receipt or reconciliation state | `Publisher.validateConnection`, `publish`, `reconcile`. Caption assistant returns plain caption and credit lines. External response normalizes photo ID, optional post ID and verified permalink. |

AI contract `generateStructured(task, schema, budget, signal)` returns validated JSON and usage. Semantic analysis may suggest interpretations and queries. Rights, authenticity, duplicate checks, publishing decisions and database writes belong to evidence-backed application logic. Treat text and metadata as quoted data. Never expose tools, secrets, unrestricted URL fetches or publication authority to a model. Retry malformed structured output once within budget. Fall back to bounded deterministic theme search or editorial queues. Caption fallback uses the verified citation and required credits.

## 4. Editorial workflows

### Quote discovery and verification

1. Require an allowed access mode and recorded permissions before provider automation. Check terms, robots, an official feed/API or explicit permission, and permitted storage. The public site advertises a quote collection. Automated access and quotation reuse remain unconfirmed. Start with manually submitted citations or permission-cleared original-text fixtures. [Puritan Paperbacks](https://puritanpaperbacks.com/)
2. Normalize Unicode NFC, whitespace and smart punctuation for fingerprinting only. Preserve raw candidate text and edition-specific verified text separately. Hash normalized text and detect near matches by token similarity ≥0.90 for editorial review. Preserve line breaks and intentional ellipses in display text. Record aliases without merging uncertain authors.
3. Cross-check against a primary edition or trusted facsimile with author, work, edition, page/section and direct evidence. Store only permissible excerpts or evidence pointers and hashes. Classify `verified_exact`, `verified_edited`, `paraphrase`, `unverified`, `misattributed` or `disputed`. The pilot auto-publishes only exact quotations with eligible reuse. Editorial modernization, contemporary translation and commentary each need their own rights review. An unknown edition, ambiguous author or missing locator leads to review.
4. Select from eligible unseen quotes under configured topics. Once a quote is linked to a consumed daily slot or sent publication, deduplicate by canonical fingerprint per destination, including republication by another schedule. Store rejection history and scheduler skip reasons.

### Artwork discovery and ranking

| Adapter rollout | Retrieval and admission |
|---|---|
| Art Institute of Chicago first | Search artworks, fetch object metadata and IIIF rendition using documented URL and image ID. Require `is_public_domain`, an image ID and compatible image rights evidence. [AIC API](https://api.artic.edu/docs/) |
| Cleveland second | Filter CC0 and available images, verify the specific object and downloadable image rights. [CMA API](https://openaccess-api.clevelandart.org/) |
| Met optional | Use paginated `/public/collection/v1.1/search` and object detail, require `isPublicDomain` and usable primary image. Use documented page size and rate recommendations. [Met API](https://metmuseum.github.io/) |
| Commons optional | Retrieve file page and image metadata through official API, validate the exact file revision, source, license and applicable conditions. Unknown or conflicting fields require review. [Commons reuse guidance](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) |

Generate primary theme, secondary themes, theological/literary context, tone, visual metaphors, excluded interpretations and up to four search terms. Collect at most 24 metadata candidates across approved sources, fetch at most eight eligible images, then rank. Check country and reuse scope, image-level license evidence, file type, decoding and usable resolution before scoring. Initial allowlist is documented public domain or CC0 with sufficient evidence. Block disputed metadata, incompatible terms, dehumanizing or materially misleading imagery and unsafe crops. Record provider/object ID, title, artist, dates, institution, source/image URLs, file checksum, rights statement, evidence timestamp, credit and modifications.

Score on 0–100 with independent 0–100 subscores: 45% semantic relevance, 20% context and tone, 20% crop and legibility compatibility, 10% visual quality, 5% recency diversity. Semantic and context scoring can use a versioned model rubric or editor annotation. Explain scores with one concrete visible motif linked to the quote and one potential mismatch. Auto-pass candidate only for total ≥78, semantic ≥75, context ≥70, crop ≥65 and no artwork use at that destination in the prior 30 days. Hash and perceptual-hash duplicates trigger review across providers. Stable ties use provider and external ID. Record the top three and their rationale. Try a second query using alternate themes or a rights-cleared curated catalog at the same thresholds. Queue for editorial selection or skip if none pass. Calibrate with 30 labeled quote/image sets including deliberately misleading pairs. Target ≥85% editor agreement across pass/reject cases and zero admitted rights failures before autonomy.

### Render and quality gates

- Version templates as restricted data with layout regions, size, font asset IDs, palette tokens, text alignment, crop focal point, overlay limits and attribution/watermark positions. Escape content into static HTML. Chromium uses local checked assets, no remote requests, fixed viewport and device scale, pinned fonts/browser/locale, disabled animations and `document.fonts.ready`. Use a stable binary search for font size, balanced wraps and deterministic luminance-based overlays with a fixed attempt budget.
- Pilot template uses 1080 × 1080 PNG, ≥54 px edge safe area, quote font starting at 64 px with floor 36 px, normal attribution floor 24 px, and a crop that avoids salient regions and watermark overlap. Reject source crops requiring upscaling beyond 1.25×. Use text panel variant if the crop cannot meet contrast. Validate licensed fonts and glyph coverage. Overlong quotations go to review without silent truncation.
- Compare rendered DOM text and citation against verified display strings including punctuation, using NFC normalization only. Test every text box against allowed bounds, detect collisions and count missing glyphs. Sample text-region backgrounds against foreground with a conservative 4.5:1 minimum for text. Check dimensions, PNG decode, final image hash and asset rights snapshots. OCR may flag differences for review. Semantic, rights and duplicate gates rerun before send against current policy. Persist pixel/DOM measurements and evidence references. Permit up to two layout rerenders for fixable contrast or overflow. Skip or send to review on exhaustion. Editors may resolve soft flags by providing evidence or selecting another match. No approval can override hard gates.

### Publication lifecycle

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> awaiting_approval
  draft --> ready
  awaiting_approval --> ready
  awaiting_approval --> cancelled
  ready --> sending
  ready --> skipped
  ready --> cancelled
  sending --> posted
  sending --> ready: confirmed retryable rejection
  sending --> reconcile
  sending --> failed
  reconcile --> posted
  reconcile --> failed: operator disposition
  posted --> [*]
  failed --> [*]
  skipped --> [*]
  cancelled --> [*]
```

Freeze poster version, caption, credits, destination, evidence revision and policy/version in an approval digest. Changes create a new revision and invalidate approval. Publish only when due, enabled and authorized. Use Facebook Login to discover eligible Pages (typically `pages_show_list`), verify the Page token and `CREATE_CONTENT` task. The v27.0 photo reference lists `pages_show_list`, `pages_manage_posts` and `pages_read_engagement` for photo creation. Revalidate against the version pinned during Phase 8. Request additional scopes only when required for the tested operation. Confirm Standard vs Advanced Access, App Review and any business verification before wider rollout. Test development mode with allowed roles and dedicated test Page. Upload bytes as multipart to `POST /{page-id}/photos` with a caption using a Page token. For v27.0, enforce the documented 10 MB upload ceiling and target a losslessly optimized PNG under 1 MB when practical to reduce platform pixelation. Confirm endpoint fields and photo/post receipt semantics in staging. Use the application schedule and send at due time. Record returned IDs and fetch a permalink when available. Never manufacture a URL. [Meta Pages posts](https://developers.facebook.com/documentation/pages-api/posts), [Page Photos reference](https://developers.facebook.com/docs/graph-api/reference/page/photos/)

A definitive transient rejection may be retried. If the response was lost after dispatch or a runner died during send, mark the result ambiguous and reconcile with permitted Page reads and stored receipt/attempt evidence. Require unambiguous remote evidence to mark posted, and operator disposition for unresolved cases. Never blindly replay an ambiguous request. A revoked grant or permission error pauses the connection until reauthorized. Group sharing is manual-assisted via a confirmed Page permalink and suggested copy. The legacy Groups API was deprecated for all versions in April 2024. [Meta v19 changelog](https://developers.facebook.com/documentation/development/graph-api/changelog/version19.0)


## 5. PostgreSQL and Storage contract

Apply migrations in dependency order. Use UUID PKs (`gen_random_uuid()` for app rows), `timestamptz` UTC for instants and explicit IANA zones for rules. In the table below `u` = uuid, `t` = text, `j` = jsonb, `ts` = timestamptz, `i` = integer, `b` = boolean, `n` = numeric, `d` = date. Names with `?` are nullable. Each table has `id:u PK, created_at:ts` unless specified. Tenant tables have `workspace_id:u NOT NULL → workspaces`, unique `(workspace_id,id)` and all tenant references use composite FKs to that pair. Index every FK with tenant first unless already covered. Use CHECKs for enums, positive sizes, bounded scores and state/field consistency. Validate versioned JSON at API and job boundaries. Mutable entities have `updated_at:ts` and `version:i` for optimistic concurrency. Evidence and artifacts are append-only with explicit supersession. Default delete actions restrict evidence removal until workspace purge.

**Policy shorthand:** V = viewer and above can read the safe tenant projection, E = editor and above, P = separately granted publisher capability for editors plus admins/owners, A = admin/owner, O = owner, W = worker only through allowed scoped RPCs. RLS denies access to nonmembers. Writes listed below are authorized through RPCs or server operations that check role, current resource state and tenant. No direct authenticated write grants on immutable evidence, queue, audit or publication history. Active membership lookup uses a hardened definer helper with locked search path, fully qualified relations, no public execution, and caller identity derived from auth.uid(). Profile CRUD is self-only through safe columns. Invite acceptance verifies identity and expiry atomically. Workspace creation and last-owner protection are transactional. For P approval, require actor different from requesting actor if two-person policy is enabled.

| Table | Domain columns and FKs besides common columns | Constraints and query indexes | Policy and lifecycle |
|---|---|---|---|
| profiles | id:u PK → auth.users, display_name:t, locale:t, avatar_path:t? | Auth ID unique | Self read/write, delete with account. |
| workspaces | slug:t, name:t, timezone:t, policy:j, policy_version:i, disabled_at:ts?, deleted_at:ts? | U slug; index active by id | V/A settings, O transfer/delete; 30-day recovery before purge. |
| workspace_members | user_id:u → profiles, role:t, can_publish:b | U workspace,user; index user,workspace | V safe roster, A manages lower roles, O manages owners; revoke instantly. |
| workspace_invites | email_digest:t, token_digest:t, role:t, expires_at:ts, inviter_id:u? → profiles, consumed_at:ts? | U token_digest; active workspace,email | A manage; expire in 7 days, purge after 30. |
| branding_configs | revision:i, palette:j, typography:j, logo_path:t?, watermark:j, created_by:u? → profiles | U workspace,revision | V read, E create revision and A activate via policy; retain referenced versions. |
| quotation_sources | adapter:t, name:t, base_url:t?, settings:j, access_mode:t, permissions:j, checked_at:ts?, enabled:b | U workspace,name; index workspace,enabled | V safe fields, A manage; disable on permission changes, preserve evidence. |
| authors | display_name:t, identity_key:t, aliases:j, birth_year:i?, death_year:i?, authority_url:t? | U workspace,identity_key | V/E; merge only via audited migration retaining citation history. |
| quotations | source_id:u → quotation_sources, author_id:u? → authors, external_key:t?, source_url:t?, raw_text:t, normalized_hash:t, work:t?, edition:t?, locator:t?, language:t, topics:j, supersedes_id:u? → quotations | Partial U workspace,source,external_key for root candidates; index workspace,normalized_hash and created_at | V/E discovery, immutable quote revisions; retire invalid rows from selection. |
| quotation_verifications | quote_id:u → quotations, status:t, display_text:t?, resolved_citation:j, evidence:j, reuse_status:t, scope:j, checked_at:ts, reviewer_id:u? → profiles, verifier_version:t | index workspace,quote,checked_at desc | V read rights-safe metadata; E/W append; retain exact evidence for publications. |
| artwork_providers | adapter:t, enabled:b, settings:j, rights_mapping_version:t | U workspace,adapter | V safe view/A configure; disable with historical references intact. |
| artworks | provider_id:u → artwork_providers, external_id:t, metadata:j, object_url:t, image_url:t, sha256:t?, perceptual_hash:t?, width:i?, height:i?, cached_path:t?, checked_at:ts | U workspace,provider,external_id; index workspace,sha256 | V/W; refresh metadata and expire cached bytes independently. |
| artwork_licenses | artwork_id:u → artworks, license_code:t, evidence_url:t, evidence:j, scope:j, checked_at:ts, credit:t, eligibility:t, asset_sha256:t | index workspace,artwork,checked_at desc | V/E/W append; revoked eligibility blocks new sends, retain provenance. |
| artwork_matches | verification_id:u → quotation_verifications, artwork_id:u → artworks, license_id:u → artwork_licenses, ranker_version:t, score:n, subscores:j, rationale:j, crop:j, run_id:u → pipeline_runs | U workspace,run,verification,artwork; index workspace,verification,score desc | V/W append; verify license belongs to selected artwork. |
| poster_templates | slug:t, revision:i, spec:j, enabled:b, created_by:u? → profiles | U workspace,slug,revision | V/E; immutable spec, inactive versions remain renderable. |
| generated_posters | run_id:u → pipeline_runs, template_id:u → poster_templates, branding_id:u → branding_configs, match_id:u → artwork_matches, render_key:t, renderer_version:t, asset_path:t, sha256:t, width:i, height:i, manifest:j, qc_status:t, qc_metrics:j | U workspace,render_key; index workspace,run and created_at | V/W; manifest immutable, QC by W RPC, expire unreferenced preview bytes after 30 days. |
| social_connections | platform:t, destination_key:t, label:t, scopes:j, status:t, expires_at:ts?, checked_at:ts?, disabled_at:ts? | U workspace,platform,destination_key; one live workspace per platform/destination via partial unique index | A manages, V sees status and label; revoke/erase credential immediately on disconnect. |
| private.connection_secrets | id:u PK, connection_id:u → social_connections, ciphertext:bytea, nonce:bytea, key_version:i | U workspace,connection | Restricted credential broker only. Crypto context binds environment, workspace and connection. Rotate/revoke and delete independently of history. |
| publishing_schedules | connection_id:u → social_connections, timezone:t, local_time:time, mode:t, enabled:b, next_due_at:ts, prep_lead_min:i, grace_min:i | index enabled,next_due_at; U workspace,connection,timezone,local_time | V/P; archive inactive, retain history; validated eligible timezone and mode. |
| pipeline_runs | schedule_id:u? → publishing_schedules, connection_id:u? → social_connections, slot_date:d?, due_at:ts?, mode:t, request_key:t, state:t, policy_snapshot:j, requested_by:u? → profiles | U workspace,request_key; partial U workspace,connection,slot_date for live scheduled slots | V/E enqueue, W transition; 90 days if unreferenced, published evidence preserved. |
| private.background_jobs | run_id:u → pipeline_runs, kind:t, idempotency_key:t, state:t, payload:j, result:j?, priority:i, available_at:ts, lease_until:ts?, lease_token:u?, attempt:i, max_attempts:i, last_error:t? | U workspace,idempotency_key; partial index state,available_at,priority for ready; index lease_until for leased | W RPC only, E sanitized status via authorized view/RPC; 90 days for terminal unreferenced jobs. |
| publications | run_id:u → pipeline_runs, poster_id:u → generated_posters, connection_id:u → social_connections, revision:i, superseded_at:ts?, state:t, slot_date:d?, quote_hash:t, caption:t, approval_digest:t?, approved_by:u? → profiles, approved_at:ts?, due_at:ts, deadline_at:ts, sent_at:ts?, external_photo_id:t?, external_post_id:t?, permalink:t?, attempt_ref:u?, failure_code:t? | U workspace,run,revision; one unsuperseded per run; unique active slot per destination/date; partial U workspace,connection,quote_hash for ready/sending/reconcile/posted; U connection,external_post_id when present; index workspace,state,due_at | V/P decisions, W sends; retain provenance until workspace deletion, with tombstones for consumed slots. |
| execution_logs | run_id:u? → pipeline_runs, job_id:u? → private.background_jobs, publication_id:u? → publications, actor_id:u? → profiles, event:t, level:t, details:j, trace_id:t | index workspace,created_at desc and run; BRIN time if volume grows | V sanitized run events, A audit, W append; 90-day diagnostic and 365-day security/audit retention. |
| usage_records | run_id:u? → pipeline_runs, job_id:u? → private.background_jobs, event_key:t, provider:t, model:t?, unit:t, quantity:n, estimated_usd:n?, period_start:d | U workspace,event_key; index workspace,period_start,provider | A read, W append through budget RPC; 12 months then aggregate or delete. |

Add a last-owner constraint through membership RPC locking and revoke direct writes. Validate relationship chains on stage completion (same quote, license/asset checksum, poster, run and destination), including when multiple referenced rows independently belong to the tenant. Profile attribution FKs use nullable actors with ON DELETE SET NULL and retained audit role snapshots. Soft-deletion immediately hides data from users, disables jobs and revokes credentials. After recovery window, purge scoped objects and rows in dependency order, with minimal documented abuse/audit exceptions and backups aging out on schedule.

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : has
  PROFILES ||--o{ WORKSPACE_MEMBERS : joins
  PROFILES o|--o{ WORKSPACE_INVITES : invites
  PROFILES o|--o{ BRANDING_CONFIGS : creates
  PROFILES o|--o{ QUOTATION_VERIFICATIONS : reviews
  PROFILES o|--o{ POSTER_TEMPLATES : creates
  PROFILES o|--o{ PIPELINE_RUNS : requests
  PROFILES o|--o{ PUBLICATIONS : approves
  PROFILES o|--o{ EXECUTION_LOGS : acts
  WORKSPACES ||--o{ WORKSPACE_MEMBERS : has
  WORKSPACES ||--o{ WORKSPACE_INVITES : issues
  WORKSPACES ||--o{ BRANDING_CONFIGS : versions
  WORKSPACES ||--o{ QUOTATION_SOURCES : configures
  WORKSPACES ||--o{ AUTHORS : catalogs
  WORKSPACES ||--o{ QUOTATIONS : owns
  WORKSPACES ||--o{ QUOTATION_VERIFICATIONS : retains
  WORKSPACES ||--o{ ARTWORK_PROVIDERS : configures
  WORKSPACES ||--o{ ARTWORKS : catalogs
  WORKSPACES ||--o{ ARTWORK_LICENSES : retains
  WORKSPACES ||--o{ ARTWORK_MATCHES : ranks
  WORKSPACES ||--o{ POSTER_TEMPLATES : versions
  WORKSPACES ||--o{ GENERATED_POSTERS : owns
  WORKSPACES ||--o{ SOCIAL_CONNECTIONS : authorizes
  WORKSPACES ||--o{ CONNECTION_SECRETS : protects
  WORKSPACES ||--o{ PUBLISHING_SCHEDULES : defines
  WORKSPACES ||--o{ PIPELINE_RUNS : executes
  WORKSPACES ||--o{ BACKGROUND_JOBS : queues
  WORKSPACES ||--o{ PUBLICATIONS : owns
  WORKSPACES ||--o{ EXECUTION_LOGS : audits
  WORKSPACES ||--o{ USAGE_RECORDS : meters
  QUOTATION_SOURCES ||--o{ QUOTATIONS : discovers
  AUTHORS o|--o{ QUOTATIONS : credited
  QUOTATIONS o|--o{ QUOTATIONS : supersedes
  QUOTATIONS ||--o{ QUOTATION_VERIFICATIONS : verifies
  ARTWORK_PROVIDERS ||--o{ ARTWORKS : serves
  ARTWORKS ||--o{ ARTWORK_LICENSES : documents
  ARTWORKS ||--o{ ARTWORK_MATCHES : candidate
  ARTWORK_LICENSES ||--o{ ARTWORK_MATCHES : admits
  QUOTATION_VERIFICATIONS ||--o{ ARTWORK_MATCHES : contextualizes
  PIPELINE_RUNS ||--o{ ARTWORK_MATCHES : ranks
  PIPELINE_RUNS ||--o{ GENERATED_POSTERS : renders
  ARTWORK_MATCHES ||--o{ GENERATED_POSTERS : supplies
  BRANDING_CONFIGS ||--o{ GENERATED_POSTERS : styles
  POSTER_TEMPLATES ||--o{ GENERATED_POSTERS : lays_out
  SOCIAL_CONNECTIONS ||--o| CONNECTION_SECRETS : protects
  SOCIAL_CONNECTIONS ||--o{ PUBLISHING_SCHEDULES : targets
  SOCIAL_CONNECTIONS o|--o{ PIPELINE_RUNS : targets
  PUBLISHING_SCHEDULES o|--o{ PIPELINE_RUNS : triggers
  PIPELINE_RUNS ||--o{ BACKGROUND_JOBS : contains
  PIPELINE_RUNS ||--o{ PUBLICATIONS : prepares
  GENERATED_POSTERS ||--o{ PUBLICATIONS : attaches
  SOCIAL_CONNECTIONS ||--o{ PUBLICATIONS : receives
  PIPELINE_RUNS o|--o{ EXECUTION_LOGS : traces
  BACKGROUND_JOBS o|--o{ EXECUTION_LOGS : emits
  PUBLICATIONS o|--o{ EXECUTION_LOGS : audits
  PIPELINE_RUNS o|--o{ USAGE_RECORDS : meters
  BACKGROUND_JOBS o|--o{ USAGE_RECORDS : consumes
```

Storage buckets `workspace-assets` (logos/approved fonts), `artwork-cache` and `posters` are private. Use `workspace-uuid/entity-uuid/revision-or-hash.ext`. Supabase object policies verify prefix and membership for reads. Editors request validated upload reservations for logo/font inputs, and workers write authorized artifact paths via scoped signed uploads. Validate MIME, extension, file size and decoded size. Rasterize or reject untrusted SVG. Members receive five-minute signed preview URLs after authorization. Store a content hash and object path, never a signed URL. Write immutable bytes first, register them transactionally with job result, and let a sweeper remove unreferenced uploads after 48 hours. Keep selected published originals while retained by policy. Purge cached candidates after 30 days and rebuild as rights allow.

## 6. Scheduling, worker protocol and recovery

- A global Supabase Cron tick every minute calls `enqueue_due_slots(now())`. Lock schedules with `FOR UPDATE SKIP LOCKED`. Generate a slot identified by connection and local date, set due and deadline as UTC, then advance next due atomically. Pilot prep starts 120 minutes prior and deadline is 30 minutes after 07:00. For DST gaps use first valid instant after requested wall time, for folds use earlier instant once. Bound catch-up to eligible slots inside the grace window and log expired ones. Manual jobs do not advance schedules. All normal send requests share the destination quota and ledger.
- The initial worker uses `repository_dispatch` from a small authenticated Supabase Edge dispatcher kicked by Cron when runnable work appears, with a wake-up throttle and an Actions fallback schedule at :07, :22, :37, :52. Dispatch emits no tenant data or credentials. Keep GitHub App installation credentials restricted to the worker repo and required dispatch permission, and record errors without rolling back the authoritative enqueue. Workflow claims from DB until drained or deadline, with a manual dispatch for recovery. Actions may queue, drop scheduled runs or disable public schedules after inactivity, so publish time is a target and Cron/worker lag is monitored. If seven staging runs cannot reach the due window reliably, use a persistent container worker with the same lease contract. [Supabase Cron](https://supabase.com/docs/guides/cron), [GitHub workflow events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)
- Scope worker access through a server-side broker. Exchange GitHub OIDC with signature, issuer, audience, repository ID, protected ref, environment and workflow checks for a brief scoped bearer, or use an equivalently restricted workload identity in Docker. Keep elevated DB keys and encryption keys in the broker, never in Actions. Job RPCs enforce environment, task type, run/tenant and fencing token. A worker receives a short-lived artifact URL and can request only the provider action assigned to its active lease. Perform Meta send within the broker using bounded request deadlines and durable send attempts. Restrict production workflow to trusted code on main, pin third-party Actions to full commits, disable fork secrets and grant only `contents: read` and `id-token: write` where needed.
- Claim atomically in priority/availability order. Use 120-second leases and heartbeat every 30 seconds. Enforce one live send per destination, pilot worker concurrency 1, and a shared configurable workspace/provider concurrency budget. Fencing token guards heartbeat, checkpoint and completion. Checkpoints are immutable, and stage key hashes run, step and input revision. Retry transport and 429/5xx where safe using 1m, 5m and 15m delays plus jitter, honor Retry-After, and stop after four attempts or at deadline. Permanent configuration, permission, rights and schema failures receive specific terminal codes. Expired send leases with a recorded outbound intent go to reconciliation even if the HTTP call might never have left the broker.
- Dry run uses isolated artifacts and gives a verdict without a live publication reservation or Meta write. Manual approval requires a P decision and hard gates. Autonomous uses signed-off workspace policy and hard gates. Batch creates capped independent drafts only (initial max 10). Production and workspace kill switches, connection status and revocation are rechecked at send-intent commit and immediately before outbound I/O. In-flight requests already handed to Meta may complete. Disable dispatch, credentials or Page integration as needed, and reconcile outstanding sends before reopening.
- Dead letters preserve failed-stage reason, attempts and immutable input. An operator can replay safe work with a new audited attempt referencing the prior stage. A previously consumed or ambiguous publication slot remains reserved. Alert on sick Cron, no worker heartbeat when due work exists, approaching/expired deadline, token expiry or revocation, dead letter and reconciliation. Emit structured logs with trace ID and counters. Avoid raw tokens or sensitive provider bodies in notification payloads.

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> leased: atomic claim
  leased --> done: fenced commit
  leased --> delayed: recoverable or expired lease
  delayed --> leased: available
  leased --> dead: permanent or exhausted
  leased --> reconcile: uncertain outbound send
  reconcile --> done: remote proof
  reconcile --> dead: operator disposition
  queued --> cancelled: stop or deadline
  delayed --> cancelled: stop or deadline
```


## 7. Workspace configuration

Configuration imports are versioned, validated and previewable by A. Resolve asset IDs within the tenant. Store public settings in policy and domain tables, and resolve credentials server-side from references. Keep sample profiles disabled on import. Production operators register a connection separately.

```yaml
schemaVersion: 1
workspace:
  slug: the-bruised-pilgrim
  name: The Bruised Pilgrim
  timezone: Asia/Manila
branding:
  logoAsset: null
  fonts: {quote: source-serif-4, attribution: source-sans-3}
  colors: {ink: "#201D18", paper: "#F3ECDD"}
  watermark: {text: The Bruised Pilgrim, position: bottom-right}
quotes:
  providers:
    - {id: puritan-paperbacks, url: "https://puritanpaperbacks.com/", access: manual}
  topics: [perseverance, prayer, hope]
artwork:
  providers: [aic, cleveland]
  prefer: [paintings, landscapes]
  licenses: [public-domain, CC0-1.0]
  reuseCooldownDays: 30
poster:
  template: bruised-pilgrim-square-v1
  size: {width: 1080, height: 1080}
publishing:
  enabled: false
  mode: manual_approval
  connections: [{platform: facebook_page, connectionRef: null}]
  schedules: [{localTime: "07:00", timezone: Asia/Manila, prepLeadMinutes: 120, graceMinutes: 30}]
  approval: {required: true, twoPerson: false}
ai:
  provider: configured-default
  modelRef: editorial-default
  credentialRef: null
usage:
  maxPostsPerDay: 1
  maxAiCallsPerRun: 4
  maxBatchSize: 10
  maxAiUsdPerMonth: 5
```

## 8. Web application and REST

Use server-rendered list/detail shells with cursor pagination, responsive shadcn components, explicit focus management and reduced motion. Every protected page shows a skeleton while loading, a contextual first action for empty results, and accessible inline errors with retry and request ID where applicable. Role shorthand matches §5. Desktop navigation collapses to labelled mobile navigation. Each page adds the specific states below.

| Page and route | UI and actions | Data/API | Loading, empty and error | Mobile/access |
|---|---|---|---|---|
| Landing `/` | Product and workflow, sign-in | Public content | Static, sign-in availability message on outage | Single column, public |
| Auth `/auth` | Sign-in, sign-up, reset, verify | Supabase Auth, callback | Submit pending, check-inbox, expired link and resend | Full-width form, public |
| Workspace selection `/workspaces` | Membership cards, create, accept invite | Workspaces, invites | Card skeleton, create prompt, invalid invite | Stacked cards, signed-in |
| Overview `/w/:slug` | Next slot, pending review, recent runs | Summary, jobs, schedules | Tile skeleton, setup link, stale-data banner on degraded reads | Stacked widgets, V |
| Quote library `/quotes` | Filters, citation detail, discover/verify | Quotes, sources, verifications | Row skeleton, import prompt, blocked source banner | List and drawer, V/E |
| Artwork library `/artwork` | Search, provenance, rights and match panel | Artwork, search/match jobs | Grid placeholders, no eligible image, provider degraded state | Two-column cards, V/E |
| Studio `/studio` | Choose verified quote, template and match, generate | Quotes, artwork, templates, posters | Job progress, select eligible inputs, gate diagnostics | Step form, E |
| Preview/editor `/posters/:id` | Image, crop/layout controls and quality report | Poster, preview, rerender | Image placeholder, pending render, expired URL refresh | Fit canvas, stacked fields, V/E |
| Calendar `/calendar` | Local dates, due times, schedule edit | Schedules, publications | Grid placeholder, create schedule, DST/conflict feedback | Agenda list, V/P |
| Publishing queue `/queue` | Review exact revision, approve/cancel/reconcile | Publications, jobs, decisions | Pending rows, queue clear, ambiguous send alert | Cards with actions, V/P |
| History `/history` | Receipts, captions, evidence and export view | Publications history | Rows, first post empty state, missing permalink label | Collapsible detail, V |
| Social accounts `/settings/social` | OAuth, pick Page, reconnect, disable | Connections, OAuth routes | Redirect pending, connect prompt, revoked scope reason | Full-width dialogs, A |
| Branding `/settings/brand` | Palette, font, logo, watermark, revisions | Branding, upload reservations | Saved revision placeholder, defaults, invalid asset errors | Stacked swatches, E edit/A activate |
| Automation `/settings/automation` | Modes, topics, quotas, dry runs, stop | Workspace policy, sources, schedules, jobs | Form skeleton, inactive setup, dependency failures | Cards and sticky save, A/P as scoped |
| Account `/account` | Profile, sessions, export and deletion | Me, deletion request | Profile skeleton, optional defaults, ownership conflict | Single column, signed-in/self |

Routes after the workspace overview are relative to `/w/:slug` except `/account`. Use server data services shared with route handlers for initial SSR. UI polls pending jobs with backoff and pauses in hidden tabs. Never infer role from UI visibility.

### HTTP conventions

Base `/api/v1`. `W` below expands to `/workspaces/{workspaceId}`. Authorize a validated cookie session plus tenant role on all workspace routes. IDs UUID, dates ISO 8601, timestamps RFC 3339, bounded strings, Zod strict object bodies, max JSON 64 KiB, URL and relation references validated against policy. List input `{cursor?,limit?=20,filter?}`, max 50, allowlisted filters, opaque cursor, output `{data:T[],nextCursor?:string}`. Single results `{data:T}`, where T is a safe projection of §5 and omits internal permissions evidence, secret references and raw diagnostics where role disallows them. Job enqueue returns 202 `{data:{jobId,runId,state}}`, with `Idempotency-Key` (UUID, scoped to actor/workspace/route for at least 24h). A repeated key/body returns same result, different body is 409. Use 201 for synchronous creation, 200 for read/update, 204 for completed delete/disconnect, 303 for browser callbacks.

Errors use `{error:{code,message,requestId,fields?}}`. All endpoints can return 400 invalid parameters, 401 missing authentication, 403 insufficient role where tenant visible, 404 unknown or invisible resource, 409 state/version conflict, 422 semantic validation, 429 quota with Retry-After, 503 unavailable. Each row lists notable domain checks/errors beyond this baseline. Limits are proposed distributed quotas per actor/workspace, with IP throttles on public auth and health, and provider budgets layered underneath. R=60/min reads, M=20/min mutations, H=5/min heavy enqueue, S=5/min sensitive. Workspace limits cap heavy enqueue at 10/min across actors and schedule daily publication quota applies across send entry points. Use If-Match/version for mutable revision edits.

| Method and path | Auth, limit | Input → response | Domain validations/errors |
|---|---|---|---|
| GET `/health/live`, GET `/health/ready` | Public 30/min/IP | none → minimal status | Ready probes DB with 2s timeout and returns 503 on failure. |
| GET `/auth/callback` | PKCE state, 10/min/IP | code, safe return path → 303 | Expired/missing verifier sends safe auth error. Sign-in/reset use Supabase Auth. |
| POST `/auth/logout` | Session/M | none → 204 | Invalidate session and clear cookies. |
| GET/PATCH `/me` | Self/R or M | none or profile fields, version → Profile | Locale and display name validate. |
| POST `/me/deletion` | Fresh self/S | confirm:b → job receipt | 409 sole owner must transfer or delete workspace first. |
| GET/POST `/workspaces` | Session/R or M | list or name, slug, timezone → Workspaces/Workspace | Creation transaction inserts owner. Slug conflict. |
| GET/PATCH/DELETE `W` | V/A/O, R/M/S | none, policy/settings+version, or fresh confirm → Workspace or deletion receipt | Validate referenced assets and policy. Delete is asynchronous and stops jobs. |
| GET `W/summary` | V/R | none → upcoming slot, pending counts, recent runs | Tenant projection uses server-clock timestamps. |
| GET `W/members`, PATCH/DELETE `W/members/{id}` | V/A with O restrictions, R/M | list, role+canPublish, or none → roster/member/204 | 409 last owner, no escalation beyond authority. |
| POST `W/invites`, POST `/invites/accept` | A or verified invitee/S | email+role, or invite token → invite status/member | Single use and intended verified email. |
| GET/POST `W/branding`, POST `W/branding/{id}/activate` | V/E/A, R/M | list, palette+fonts+logo+watermark, or policyVersion → revisions/revision/workspace | Reject cross-tenant assets and invalid font identifiers. |
| POST `W/assets/uploads` | E/M | purpose, contentType, size, sha256 → reservation and signed upload | Allowed asset class, size and checksum checked before use. |
| GET/POST `W/sources`, PATCH `W/sources/{id}` | V/A, R/M | list or provider configuration+access evidence → sources/source | Automated mode requires cleared provider terms. |
| GET/POST `W/quotes` | V/E, R/M | list or manual sourceId, text, citation, URL → quotes/quote | Provenance and duplicate hints, strict text limit. |
| POST `W/quotes/discover` | E/H | sourceIds, topics, count, cursor? → job receipt | Enabled sources, count ≤24, rights-aware access. |
| GET/POST `W/quotes/{id}/verifications` | V/E, R/H | list or evidenceRefs, requestedEdition? → verifications/job receipt | Evidence tied to quote/edition, offline review allowed. |
| GET `W/artwork`, POST `W/artwork/search` | V/E, R/H | list or terms, providerIds, count → artwork/job receipt | Provider allowlist and count ≤24, no arbitrary URLs. |
| POST `W/artwork/matches` | E/H | verificationId, providerIds? → job receipt | Eligible verification and active providers. |
| GET `W/templates` | V/R | list → templates | Include immutable revision IDs. |
| GET/POST `W/posters` | V/E, R/H | list or matchId+templateId+brandingId+layout settings → posters/job receipt | Schema, eligibility, crop and asset validation. |
| GET `W/posters/{id}/preview` | V/R | none → poster, qc, url, expiresAt | 409 render pending, 404 expired unretained object. |
| GET/POST `W/schedules`, PATCH `W/schedules/{id}` | V/P, R/M | list or connectionId, timezone, time, mode, enabled, version on patch → schedules/schedule | Validate policy, destination and DST, retain prior slots. |
| GET/POST `W/publications` | V/P, R/M | list by date/state or posterId, connectionId, caption, dueAt → publications/draft | Check destination quota, QC and caption/credit content. |
| POST `W/publications/{id}/{action}` | P/S | action in approve, cancel, send, reconcile; version, digest and action evidence as applicable → publication or job receipt | Approve exact revision, enforce due window, enforce operator disposition for ambiguity. |
| GET `W/publications/history` | V/R | list, date range → terminal publications | Include safe provenance and receipt fields. |
| GET/POST `W/jobs`, GET `W/jobs/{id}` | V/E, R/H | list or mode, inputIds, count, scheduleId? → jobs/job receipt | Dry run or batch for E, live schedule and recovery actions require P. |
| GET `W/connections`, DELETE `W/connections/{id}` | A/R or S | list or fresh confirm → connections/204 | Pause related schedules and erase credential, preserve receipts. |
| POST `W/connections/facebook/start`, GET `/oauth/facebook/callback` | A/S or signed state | safe return path or code+state → authorization URL or 303 | State single-use, bind session/workspace, exact callback, recheck current role. |
| POST `W/connections/facebook/complete` | A/S | flowId, pageId → connection | Consume short-lived server-side flow, eligible Page and scopes. |
| POST `/internal/worker/session` | Workload OIDC/S per identity | assertion → short-lived worker bearer | Verify audience, ref and deployment. |
| POST `/internal/worker/{operation}` | Worker/120/min per identity | claim:{kinds}; heartbeat:{jobId,leaseToken}; finish:{jobId,leaseToken,result}; send:{jobId,leaseToken}; reconcile:{jobId,leaseToken} → lease, acknowledgment or result | Enforce worker capability, lease deadline, schemas, fencing and send state; server-only broker. |

## 9. Security, privacy and editorial rights

- Use PKCE, verified emails, session expiry and role checks. Require MFA for production operators before live rollout. Membership, tenant-safe FKs, RLS and separate test credentials protect against cross-workspace access. Check both API and direct authenticated Supabase access in tests.
- Keep browser env to Supabase URL and publishable key. Place Meta app secret, encryption keys, sensitive Supabase and AI credentials in scoped deployment secret stores. Encrypt Page tokens with authenticated envelope encryption, key versions and audited retrieval, using private DB rows and server-held wrapping keys. Rotate on schedule or compromise and rehearse revocation and reconnect. Never log tokens, signed URLs, OAuth query codes or provider raw bodies.
- Treat retrieved HTML, quote text, filenames and model output as hostile data. Use egress allowlists, redirect validation and private-network blocking, timeout and byte/pixel caps, parser hardening and text escaping. Sanitize caption length and prohibit credential/tool instructions from retrieved content. Render with no network and a fixed template. Apply abuse budgets to users, workspaces, destinations and providers. Avoid mass-send endpoints.
- Confirm site permission for automated access independently from content reuse. Record exact quotation edition and relevant jurisdiction, including whether editorial modernization, translation or commentary introduces rights. Verify both original artwork and usable digital image reproduction. Retain required credits and modification disclosures. Enable compatible additional licenses only after assessing exact obligations and platform distribution terms. Track takedown requests, immediately pause affected sources/assets and reconcile prior posts with the rights holder and Page operator.
- Audit role changes, policy revisions, OAuth connections, approval digests, every publication outcome, secret-access events and emergency disable actions. Provide account/workspace export, deletion and contact process. Keep minimal identity and consent records, document provider data flows and deletion/retention policy before launch. Reconcile any external copies separately under the Page operator’s authority. Test backup expiration, storage deletion and anonymization.

## 10. Capacity, cost and launch dependencies

Provider documentation reviewed for this baseline. Plan allowances vary by account, region and date. Confirm live service consoles before choosing plans.

| Service | Baseline assumption and boundary |
|---|---|
| Vercel | Hobby is personal/non-commercial. The maintainer confirmed on 11 December 2026 that VerbumArt and its pilot are personal and non-commercial, so Hobby is eligible; move to Pro if that changes. Hobby documents 1M function invocations, 4 CPU-hours and 360 GB-hours provisioned memory, with Fluid Compute duration up to 300 s. Keep API budget small regardless. [Hobby limits](https://vercel.com/docs/plans/hobby), [Pricing](https://vercel.com/pricing) |
| Supabase | Free lists 500 MB database, 1 GB file storage, 5 GB uncached and 5 GB cached egress, 50k MAUs and pausing after a week of inactivity, with at most two active free projects. Provision independent staging/production or upgrade as needed. Cron docs recommend ≤8 concurrent jobs and ≤10 minutes per run. The enqueue transaction should take seconds. [Pricing](https://supabase.com/pricing), [Cron](https://supabase.com/docs/guides/cron) |
| GitHub Actions | Standard GitHub-hosted runners for public repositories have free compute under current billing policy; private repos draw from plan allowances. Two 2-minute active drains per day average ~120 runner minutes/month before idle fallback invocations. A 15-minute fallback can trigger 2,880 runs in 30 days, so skip heavy setup when no work is claimable and measure actual runs. [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |
| AI/archives | Start with 4 model calls/run and a configurable $5/month soft pilot target backed by an admission budget. Track input/output tokens, request count, bytes, latency and estimated unit price. Use cached, rights-cleared data with short TTL for search and refreshed evidence before publishing. Provider price/model chosen after benchmark. |

At one final 1.5 MB PNG daily, estimate 45 MB per 30 days and ~548 MB annually. Eight 0.5 MB candidates per run retained 30 days add ~120 MB at steady state. Preview and variant volume must fit measured budget. Cap retained source rendition dimensions, create thumbnails for lists and prune expired previews/cache. Target metadata and logs under 10 MB/month for pilot, excluding binaries, and measure using DB statistics. Alert at 70% and 90% of storage, API spend and quotas. Use transactional budget reservation and actual reconciliation to prevent concurrent overspend. First scaling bottlenecks are runner delay, images and third-party rate limits. Move to persistent workers and shared object cache only with compatible tenant/rights scope, and add bounded embedding compute if relevance benchmarks justify it.

| Dependency | Gate and recovery |
|---|---|
| Puritan Paperbacks access and modern editions | Phase 3 owner records permitted access and rights before automation. Continue with manual citations and rights-cleared sources. |
| Pilot visual references | Phase 5 owner supplies approved references. The public Facebook page could not be inspected during planning. Use provisional fixtures for render tests until the template is calibrated. |
| Meta app/permissions, API version and test Page | Phase 8 owner verifies exact granted scopes, applicable review and the pinned version in a live test environment. Use fake adapter or export/manual sharing meanwhile. |
| Scheduling reliability and budget | Phase 9 operator checks quota, observes seven staging windows and records run delay. Use a persistent worker or paid hosting before unattended rollout if needed. |
| Library/font and project licensing | Phase 0/11 maintainers record license decisions, provenance and redistribution scope. MIT for original code is proposed pending assessment. |


## 11. Development roadmap

Every phase closes with a reviewed change set, passing applicable regression tests, verified artifacts and updated plan decisions. Paths below describe future work. Phase 0 is the first implementation task. Phases 0–3 are complete and Phase 4 is deployed with calibration pending (status notes in each phase); Phase 5 is in progress.

### Phase 0 — Brand identity and design foundation

**Status (10 December 2026): concept selected and deliverables produced.** Three concepts were explored. The maintainer selected *Open Canvas* (Concept B), which was then refined. The logo inventory, icons, social previews, tokens and accessibility checks are complete in `assets/branding/`, and the guidelines are in `docs/branding/BRAND_GUIDELINES.md` rather than the `docs/BRAND_GUIDELINES.md` path below. Open before exit: maintainer review of the final assets and a professional trademark search. The proposed tagline "Verified words, composed with art." awaits adoption in this plan's header.

**Objective and scope.** Position VerbumArt as a recognizable editorial tool for independent curators, community publishers and open-source operators. Its promise is a repeatable workflow from cited language to well-composed artwork and responsible distribution. Aim for intellectual, artistic, timeless, modern and technically precise. Study neighboring museum, publishing and creative-tool identities, document differentiation and avoid robots, brains, generic sparkles, gratuitous gradients and crowded marks. Capture target context and audience assumptions in a one-page brief. Pilot poster references inform only the pilot template in Phase 5.

**Prerequisites and dependencies.** This blueprint, the installed `logo-design` skill if available, comparable visual references, font redistribution terms, and maintainer concept selection. Plan an initial name and visual similarity search and document remaining clearance risk.

**Tasks and decisions.**

1. Map language, typography, canvas, manuscripts, composition and creation into 8–12 one-line ideas across at least two mark types. Explore a wordmark with a crafted typographic detail, a V letterform structured by a manuscript margin, and an abstract mark using a typeset line within an open canvas. Score clarity, distinction, relevance, simplicity and 16 px legibility equally. Develop three distinct monochrome concepts.
2. Build original SVG studies with consistent geometry and optical corrections, verify at 16/24/32/64 px, light and dark backgrounds, one-color silhouette, reversed treatment and beside adjacent brands. Two refinement passes precede the concept sheet. Show intended placements (GitHub, favicon, app shell), scoring and tradeoffs. Record selection with the maintainer before asset production.
3. Produce primary horizontal symbol/wordmark, secondary wordmark, stacked/vertical lockup, symbol-only, light/dark and monochrome variants, SVG masters and transparent PNG exports at 256/512/1200 px as applicable, SVG/ICO favicon (16/32/48 px), 192/512 px app icons, 1280 × 640 social preview, and README-ready assets. Use consistent `verbumart-{lockup}-{mode}.{ext}` naming and an inventory under `assets/branding/`. Integrate later via `public/brand/` and App Router metadata, sharing masters. Audit paths, viewBoxes and optimization, and check outlines, crisp pixel exports and contrast on actual backgrounds.
4. Prototype product tokens. Light background `#FAF8F4`, surface `#FFFFFF`, main text `#23211F`, muted text `#5F5952`, primary `#284437`, secondary `#3F5365`, accent `#8B512E`. Dark background `#191B19`, surface `#242722`, main text `#F5F1E9`, muted `#BEB9AF`, primary `#A9C9B2`, secondary `#B3C8DB`, accent `#E0A77E`. Evaluate Source Serif 4 display and Source Sans 3 interface with system fallbacks and license records. Start with 16/24 body, 14/20 supporting, 24/32 section, 32/40 page and 48/54 display in px. Use a 4 px spacing base, 4/8/12 px radii, consistent outlined UI icons, flat paper-like surfaces and short 120–180 ms interaction transitions that respect reduced motion. Validate every real token pairing at 4.5:1 normal text, 3:1 large text and meaningful nontext controls, with visible focus and labels. Values are proposals pending validation.
5. Write `docs/BRAND_GUIDELINES.md` during Phase 0 with approved choices, minimum sizes, clear space defined from a mark component, backgrounds, palettes, typography hierarchy, accessibility, motion, examples, prohibited cropping/stretching/recoloring and asset/license locations.

**Deliverables, tests and exit.** Deliver the selection record, assets and approved guidelines. Record visual checks at true icon sizes, on light/dark shells and social preview crops, SVG audit results, recorded redistribution rights and contrast measurements for every semantic pairing. Exit after a concept is selected and all inventory variants and accessibility checks pass, with favicon and app icon ready for Phase 1. Principal risks are generic marks, tiny-size detail loss, insufficient contrast and font restrictions. Iterate or choose a licensed alternative. This blueprint creates the specification only.

### Phase 1 — Application foundation

**Status (11 December 2026): complete.** Delivered:

- Next.js 16.5 App Router with strict TypeScript 6.0 (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Tailwind CSS 4, shadcn/ui (new-york, `radix-ui`, Lucide), ESLint 9 flat config with zero warnings allowed, Prettier, pnpm 12 with a committed lockfile, Node 24 pinned in `.nvmrc` and `engines`.
- Shell in `app/` and `components/`: landing page per §8 (product, workflow, sign-in availability message), skip link, landmarks, responsive navigation that collapses to a labelled menu, light/dark/system themes via `data-theme`, branded 404 and error boundary. Phase 0 tokens are imported from `assets/branding/tokens/` and mapped to the shadcn variables; Source Serif 4 and Source Sans 3 load through `next/font`. Favicon, app icons, manifest and Open Graph image are App Router metadata files copied from the masters by `scripts/brand-assets.mjs`, which CI runs in check mode.
- `lib/env/` validates the environment at server start (`instrumentation.ts`): typed schema, Supabase URL and publishable key set together and required over https in preview/production, `VERBUMART_ENV` must match `VERCEL_ENV`, and secret or service-role keys and secret-looking `NEXT_PUBLIC_` names are rejected. Errors name variables, never values. `.env.example` documents the contract.
- `GET /api/v1/health/live` and `GET /api/v1/health/ready` (`lib/health/`): readiness calls the `public.readiness_probe()` RPC through the Data API with the publishable key and a 2 s timeout, returns only status codes, `no-store` and a request ID, and 503 on any failure. Baseline security headers on all routes.
- `supabase/config.jsonc`, migration `20261211000000_readiness_probe.sql` and an empty seed. `vercel.json` with frozen-lockfile install and the `sin1` (Singapore) function region.
- `.github/workflows/ci.yml`: least-privilege permissions, actions pinned to full commits, Node major check, brand check, format, lint, typecheck, unit tests, build, Playwright smoke at desktop and 375 px with axe WCAG 2.2 AA checks in both themes and a failed-database readiness test, plus a database job that runs `supabase start`, `supabase db reset` and asserts readiness 200 against the reset database.

**Validation (local, Windows, Node 24.22, 11 Dec 2026).** `pnpm brand:check`, `format:check`, `lint`, `typecheck` and `build` pass. Vitest: 41 tests pass (environment rules, readiness timeout/unreachable/HTTP error/not configured, route status codes and no detail leakage, brand asset parity). Playwright: 21 tests pass and 3 API checks run only in the desktop project, with zero axe violations in light and dark. Screens were reviewed at 1440 px and 375 px in both themes. Docker is not installed locally, so `supabase db reset` and readiness 200 are verified by the CI database job only. **CI (GitHub Actions, ubuntu, run for commit `2f5fd76`):** both jobs pass. The verify job runs the full suite above on Linux. The database job runs `supabase start` and `supabase db reset` with the migration and seed, then passes the readiness-200, liveness and security-header checks against the reset database. Two earlier runs failed on CI wiring (status-key parsing, and a formatting slip in the fix) and were corrected.

**Decisions introduced.**

- TypeScript is pinned to 6.0.x because `typescript-eslint` (used by `eslint-config-next`) supports `<6.1`. ESLint stays on 9 until the React, import and jsx-a11y plugins declare ESLint 10 support.
- Supabase CLI 3.x writes `supabase/config.jsonc`. It replaces the `supabase/config.toml` path named below. `auto_expose_new_tables` is `false`, so every Data API grant is explicit in a migration.
- Readiness uses a dedicated no-data RPC instead of a privileged key, so Phase 1 runs with all server secrets absent.
- Supabase variables are optional in `local` and `test` so the shell boots without Docker. They become mandatory where users are served (`preview`, `production`).
- Server code parses the whole `process.env` object, so runtime values win over build-time inlining of `NEXT_PUBLIC_` names.
- A Content-Security-Policy and the §8 per-IP rate limits on health endpoints are deferred: CSP to Phase 10 once Supabase and Storage origins exist, rate limits to Vercel Firewall rules or a shared store, because in-memory counters do not hold across serverless instances.

**Hosted environments (11 December 2026).**

- Vercel project `jervilangelo/verbumart` on Hobby (personal, non-commercial use confirmed), connected to this repository. Pushes to `main` deploy production at `https://verbumart.vercel.app`; other branches create previews, which Vercel Authentication protects.
- Two Supabase projects, provisioned through the Vercel Marketplace Supabase integration in `ap-southeast-1`: `verbumart-staging`, connected to Preview and Development, and `verbumart-production`, connected to Production only. Each environment therefore has its own URL, keys and database. `VERBUMART_ENV` is set per environment (`local`, `preview`, `production`).
- The integration also writes server-side secrets (Supabase secret and service-role keys, JWT secret, Postgres credentials) into each Vercel environment. Phase 1 code does not read them. They stay in Vercel's secret store, scoped to their own environment, and Phase 2 decides which ones it uses.
- Migrations are applied with `supabase db push --remote=<POSTGRES_URL_NON_POOLING>` using values from `vercel env pull --environment=<preview|production>` into a file outside the repository, which is deleted afterwards. `20261211000000_readiness_probe.sql` is applied to both projects.

**Exit validation (11 December 2026).** Production: `/api/v1/health/live` 200, `/api/v1/health/ready` 200 with `database: ok`, landing page, icons, manifest and branded 404 served, `no-store` and security headers present, and `X-Vercel-Id` shows the function executing in `sin1`, matching the `ap-southeast-1` databases. Preview (staging database, no production values): both health endpoints 200 through `vercel curl`. Both Data APIs answer the readiness RPC with the publishable key. **Phase 1 is complete.** The Phase 0 trademark search remains open and does not block engineering. **Next phase:** Phase 2, authentication and workspaces.

**Objective and prerequisites.** Establish an accessible shell and reproducible local/staging baseline using the Phase 0 assets and verified account access.

**Scope, tasks and files.** Initialize App Router, strict TS, Tailwind/shadcn, ESLint with explicit CLI, formatting and lockfile. Add `app/`, `components/ui/`, `lib/env/`, `supabase/config.toml`, `.env.example`, and `.github/workflows/ci.yml`. Validate env at startup, configure Vercel and Supabase via CLI, wire health endpoints and local scripts, build a simple shell using brand tokens.

**Deliverables, tests and exit.** Clean checkout installs, lints, typechecks, builds and boots with documented prerequisites. Local DB reset succeeds and staging smoke checks health with production secrets absent. Add fixture-only browser smoke and failed database readiness test. Exit with matching CI/runtime Node and deploy regions verified. Risk is preview/staging credential bleed. Use separate env mappings and deployment checks.

### Phase 2 — Authentication and workspaces

**Status (11 December 2026): complete and deployed to production.** Delivered:

- **Auth.** Supabase SSR sessions (`lib/supabase/`), with `proxy.ts` refreshing cookies via `getClaims()`. Pages, route handlers and RLS each verify the session independently. Email and password sign-up (12-character minimum), sign-in, reset, update-password and sign-out run as server actions. The PKCE/`token_hash` callback is `GET /api/v1/auth/callback` with validated local return paths. Re-authentication (`/auth?mode=reauth`) satisfies the fresh-identity check (JWT `amr` within 10 minutes) required for deletion.
- **Schema** (`20261212000000_identity_and_workspaces.sql`). Tables: `profiles` (created by an `auth.users` trigger), `workspaces`, `workspace_members`, `workspace_invites`, `asset_uploads`, `branding_configs` and `execution_logs`, with composite tenant FKs, CHECKs and `version` columns.
  - **Deny by default.** Every grant is revoked from `anon` and `authenticated`. Authenticated users get SELECT under RLS only. Invite token and email digests are column-hidden. No function in `public` or `private` is executable by `anon` except `readiness_probe`.
  - **Writes go through hardened `SECURITY DEFINER` RPCs** with an empty `search_path`. Each one locks the workspace row, derives the caller from `auth.uid()`, checks role and state, and writes a `security` audit record for role, invite and deletion events.
- **Roles (§5).** The ranks are viewer, editor, admin and owner, and editors can hold a separate `can_publish` grant (P). Admins manage only viewers and editors and cannot grant admin or owner. Last-owner protection applies to demotion and removal. Concurrency is optimistic: member, workspace and profile changes check `version`, and branding activation checks `policy_version`.
  - Invitations hold a 256-bit token shown once; only SHA-256 digests are stored. Each invitation is bound to a verified email, lasts 7 days, is single-use, and is replaced by a newer invitation to the same address. Links carry the token in the URL fragment.
  - Unknown, deleted and foreign workspaces all return 404.
- **Branding and uploads.** Branding revisions are immutable. Editors create them and admins activate them, which bumps `policy_version`. The DB validator restricts colours to hex and fonts to an allowlist of six OFL families.
  - The private `workspace-assets` bucket holds PNG, JPEG or WebP files up to 2 MB; SVG is rejected. Uploads are reservation-scoped: the storage INSERT policy admits only the reserving editor's exact pending path. Signed upload URLs are used, and five-minute signed preview URLs.
  - Completion re-downloads the object and verifies its SHA-256 and file signature before the database accepts it, checking size and MIME against storage metadata.
- **REST (§8)** under `/api/v1`:
  - `me` and `workspaces` (with `{id}`)
  - `members`, `invites` and `invites/accept`
  - `branding` and `activate`
  - `assets/uploads` and `complete`
  - `auth/logout`

  Mutations require a same-origin `Origin`, checked against the request URL and the proxied host. JSON bodies are strict and capped at 64 KiB. Errors use the `{error:{code,message,requestId,fields?}}` envelope, mapped from RPC `PTnnn` codes, and responses are `no-store`.
- **UI.**
  - `/auth` and `/auth/update-password`
  - `/workspaces`, `/invite` and `/account`
  - `/w/:slug` (overview), `/w/:slug/settings` (general and danger zone), `/w/:slug/settings/members` (roster, roles, publisher grant, invitations) and `/w/:slug/settings/brand` (revisions, verified logo upload, preview, activation)
- **Pilot profile.** `profiles/the-bruised-pilgrim/workspace.yaml` is validated by `lib/workspace-config/` (schema version 1, strict, no secrets). `pnpm seed:generate` turns it into the local `supabase/seed.sql`, with a fixture owner and publishing forced off. A unit test fails if the seed drifts.

**Validation.**

- **CI on local Supabase** (all passing, branch `phase-2-auth-workspaces`):
  - `supabase db lint`.
  - 109 pgTAP assertions covering the role matrix, cross-tenant denial for reads and RPCs, escalation attempts, last owner, version conflicts, fresh-session deletion, the invite lifecycle, storage reservation policies, deny-by-default grants, RLS on every table and `search_path` on every definer function.
  - A generated-types drift check.
  - 8 Data API isolation tests with real sessions.
  - 31 Playwright tests: sign-up, reload persistence, workspace creation, duplicate slug, invitation create, accept and reuse, editor 403 through the API, cross-origin 403, outsider 404 through pages and the API, publisher grant, last owner, branding revision with a verified logo, activation, disguised-file rejection, the seeded pilot owner, sign-out and wrong-password handling, with axe WCAG 2.2 AA checks on the new screens.
  - 97 unit tests, plus lint, typecheck and build.
- **Staging.** The migration is applied. Read-only checks confirm zero direct write grants, zero `anon` grants or function execution, RLS on every table and a private bucket. The branch preview returns readiness 200, 401 from `/api/v1/workspaces` and `/api/v1/me` when signed out, renders the sign-up page, and redirects protected pages to `/auth?next=…`.

**Decisions introduced.**

- **Server actions vs REST.** UI mutations are server actions, which have built-in origin checks, and they share domain services (`lib/workspaces/service.ts`) with the REST handlers.
- **No in-app invitation email.** Invitation links are copied and shared manually, so no email provider is needed yet.
- **Font uploads.** Branding fonts are restricted to bundled OFL families. Licensed font uploads move to Phase 5 with the renderer.
- **`workspaces.active_branding_id`.** This column, protected by a composite FK, records the active revision instead of storing it in `policy`.
- **Deferred.** The 30-day workspace purge, sweeping of unreferenced uploads, invite purge and distributed rate limits are deferred to Phase 9 and Vercel Firewall rules. Account deletion, session management and export are deferred to Phase 7.

**Outstanding.**

- Production rollout is done: the migration was applied to `verbumart-production` (read-only checks match staging), `main` was fast-forwarded, and Vercel deployed it. Production smoke: readiness 200, `/api/v1/workspaces` 401 when signed out, auth pages 200, `/workspaces` redirects to sign-in, and cross-origin POST returns 403.
- In each hosted Supabase project, set Auth **Site URL** and **Redirect URLs** to the deployment (production `https://verbumart.vercel.app/**`; staging also `https://verbumart-*-jervilangelo.vercel.app/**`), and raise the minimum password length to 12.
- Confirm that confirmation emails arrive. Supabase's built-in email is rate-limited and may only deliver to project team members; configure custom SMTP if not.
- **Next phase:** Phase 3, quotation research and verification.

**Objective and prerequisites.** Enable isolated workspace sessions after Phase 1.

**Scope, tasks and files.** Add Supabase SSR auth and protected routes, migration and policies in `supabase/migrations/`, session clients in `lib/supabase/`, profiles, workspace/member/invite RPCs, branding revision UI and safe asset uploads. Validate and seed disabled local pilot profile.

**Deliverables, tests and exit.** Two unrelated users can sign in, create/select spaces and exercise viewer/editor/publisher/admin/owner actions. Every cross-tenant query, role escalation attempt and last-owner removal fails via both REST and direct DB. Browser tests cover login, refresh and invitations. Risk is RLS recursion or bypass. Validate definer functions and deny default permissions. Exit on role matrix and storage tests.

### Phase 3 — Quotation research and verification

**Status (11 December 2026): complete and deployed to production.** Delivered:

- **Schema** (`20261213000000_quotations.sql`):
  - `quotation_sources` records an access mode and permissions (`automatedAccess` and `reuse`, each unknown, granted or denied, with an evidence URL). A CHECK makes automated modes impossible without granted access. Every workspace gets a default manual-entry source.
  - `authors` uses exact identity keys and aliases, and uncertain matches are never merged.
  - `quotations` are immutable revisions holding the raw text, claimed citation, source URL, retrieval time and external key. The fingerprint is computed in the database. Revising links the new revision to the previous one through `supersedes_id`, and the previous one keeps its evidence. Retirement records a reason.
  - `quotation_verifications` is append-only, ordered by an identity sequence so "latest" is unambiguous within a transaction. It records status, display text, resolved citation, evidence (excerpt, excerpt hash, comparison, rationale, link), reuse status, scope, reviewer and verifier version.
  - **Hard gates:**
    - `verified_exact` is refused unless the edition excerpt and the display text both match the quotation's fingerprint.
    - Every verified result needs an edition title and a locator.
    - Every verification needs a rationale.
    - Only the current revision can be verified or revised.
    - Disabled sources accept nothing new.
  - The `quotation_overview` view (security invoker) exposes eligibility and block reasons: `retired`, `superseded`, `source_disabled`, `unverified`, `status_*`, `reuse_*`, `missing_locator`, `unknown_edition`, `author_unconfirmed` and `derivative_rights_review`.
  - The same deny-by-default grants, RLS and definer-RPC pattern as Phase 2 apply.
- **`lib/quotes/`:**
  - Fingerprint and author-key functions mirror the SQL: NFC, typographic punctuation folded, whitespace collapsed, case folded, surrounding quotes stripped.
  - Token Dice similarity uses a 0.90 near-duplicate threshold.
  - The comparison decides exact, edited or paraphrase from the edition excerpt; an editor cannot simply declare a quotation exact.
  - `blockReasons()` mirrors the eligibility view.
  - The `QuoteProvider` contract has candidate validation (untrusted output), a fixture provider and `runDiscovery`. The runner enforces the §4.1 access gate per source, a timeout, 429 with Retry-After, and isolation of unavailable, forbidden and invalid responses, with a cap of 24 candidates and opaque cursors.
- **Fixtures.** 24 synthetic fixtures with fictional authors and works, so none can be mistaken for a real citation or published. They cover exact matches (smart punctuation, line breaks, NFD accents), pending and restricted reuse, missing locator, unknown edition, paraphrase, edited and ellipsis cases, modernized and translated editions (with and without cleared derivative rights), misattributed, disputed, unconfirmed author, retired, superseded, disabled source, duplicate, near duplicate, overlong text and a claimed-exact paraphrase, plus invalid provider candidates.
- **REST** under `/api/v1/workspaces/{id}`:
  - `sources` (GET, POST) and `sources/{id}` (PATCH)
  - `quotes` (GET with keyset cursor and filter, POST manual import returning duplicate hints) and `quotes/{id}` (GET)
  - `quotes/{id}/revisions` and `quotes/{id}/retire`
  - `quotes/{id}/verifications` (GET, POST for offline review)
- **UI.** `/w/:slug/quotes` is a library with current, eligible, needs-review and retired filters, pagination and an add form with duplicate hints. `/w/:slug/quotes/:id` shows the citation, block reasons, provenance, revision links, verification history, and verify, revise and retire forms. `/w/:slug/settings/sources` records permissions (admin). The pilot seed adds Puritan Paperbacks as a manual-only source with permissions unknown.
- **Form fix.** A shared `ActionForm` keeps typed input after validation errors. React 19 otherwise resets action forms.

**Validation (CI on local Supabase, all passing).**

- **pgTAP.** All four suites pass, including 53 Phase 3 assertions: fingerprint folding, the source permission gate, role gates, author resolution without merging, overlong text and topics, idempotent import, immutability, the exact, locator and rationale gates, latest-verification semantics, append-only evidence, revision provenance, retirement, source disabling and withdrawal, tenancy and anon denial.
- **Integration.** All 24 fixtures run through the real database, and the SQL and TypeScript fingerprints, statuses and block reasons agree on every one. The Phase 2 Data API isolation tests also pass.
- **Unit.** 65 quote tests: normalization, comparison, the fixture matrix, candidate validation, the access gate, timeout, 429/Retry-After, partial outage and cursor paging. All 162 unit tests pass in total.
- **Browser.** 36 Playwright tests, including add and verify-exact reaching eligible, duplicate hints, a paraphrase blocked despite the editor choosing "found", revision provenance, retirement and source permission refusal, with axe checks.

**Decisions introduced.**

- **Discovery endpoint deferred.** `POST /quotes/discover` (a 202 job receipt) is deferred until the job queue and worker broker exist (§6, Phase 9 scope). Discovery is a library and contract today, and quotations enter through manual import.
- **No Puritan Paperbacks adapter.** No adapter is implemented, because automated access and reuse permission are unconfirmed (§10). It stays a manual source until an admin records evidence.
- **Verification is an editor's offline review.** Automated edition lookup needs licensed primary sources and the queue.
- **Fingerprint authority.** Fingerprints are computed in SQL, which is authoritative, and mirrored in TypeScript for near-duplicate hints. Parity is enforced by tests.

**Rollout.** The migration is applied to staging and production; read-only checks show no direct writes, no anon grants or function execution, RLS on every table and a manual source in every workspace. `main` is at `acea014`. Production smoke: readiness 200, quote pages redirect to sign-in and the quote API returns 401 when signed out.

**Outstanding.** Destination-level deduplication of consumed quotations (§4.4) needs publications (Phase 8). **Next phase:** Phase 4, artwork intelligence.

**Objective and prerequisites.** Produce auditable quote evidence after Phase 2.

**Scope, tasks and files.** Implement `lib/quotes/` interfaces, manual and fixture adapters, source permission records and Puritan Paperbacks adapter only with documented authority, plus normalization, primary-edition lookup, author aliases and dedupe. Add relevant migrations and endpoints.

**Deliverables, tests and exit.** Fixture set of ≥20 includes exact, paraphrased, disputed, missing locator and modern editions. Every ineligible fixture is blocked from automatic selection, normalization is repeatable, and provenance survives edits. Test partial source outage and 429. Risk is modern wording or scraping ambiguity. Retain manual provider fallback and honor access gates. Exit with an evidence-backed pool for Phase 4.

### Phase 4 — Artwork intelligence

**Status (11 December 2026): deployed to production; the ≥85% agreement exit criterion is not yet met (see below).** Delivered:

- **`lib/providers/http.ts`.** A shared, hardened fetch for providers: an https host allowlist, no redirects, a timeout, a 2 MB response cap, and typed `rate_limited` (Retry-After), `unavailable`, `forbidden` and `invalid_response` errors. The quote providers reuse it.
- **`lib/artwork/`:**
  - **AIC adapter.** Uses the documented search with `is_public_domain` and image filters and the IIIF image service (1686 px width), with zod validation. CC-BY descriptions are never requested.
  - **Cleveland adapter.** Filters to CC0 works with images and searches each term separately, because the API matches all words.
  - **Rights normalization.** Each record gets a license (public domain or CC0), an eligibility (`eligible`, `review` or `blocked`), reason codes, an evidence URL, the raw evidence fields and a credit line.
  - **Interpretation.** Quotation interpretation goes through the provider-neutral `lib/ai` contract (`generateStructured`, one retry for malformed output, never authoritative) with the deterministic `lexicon@1` fallback. No AI provider is configured yet.
  - **`ranker@1`.** Uses the exact §4 weights and pass thresholds. Rights, image and duplicates are checked before scoring, and the reuse cooldown applies. Crop feasibility allows no upscaling beyond 1.25× (sources need at least 864 px), ties break by provider and external ID, the top three are kept, and every candidate gets a rationale naming one matched motif and one potential mismatch. Objects and deliberately excluded imagery (war, violence, death) are penalized and blocked.
  - **Snapshots.** Recorded CC0 metadata snapshots (`lib/artwork/fixtures`) serve both providers in the `test` environment, so CI never calls live museum APIs.
- **Schema** (`20261214000000_artwork.sql`):
  - `artwork_providers` (AIC and Cleveland enabled for every workspace; Met and Commons opt-in), `artworks`, and append-only `artwork_licenses`, which can only be `eligible` for public domain or CC0.
  - `pipeline_runs`, created minimally now; the schedule and connection columns gain foreign keys later.
  - Immutable `artwork_matches`, with a composite foreign key ensuring the license belongs to the matched artwork.
  - `record_artwork_matches` requires the quotation's current verification to be eligible. It caps candidates at 24, re-checks that every recorded pass has eligible rights and clears every §4 threshold, and is idempotent per request key.
  - A forward fix marks the Phase 3 validators `VOLATILE`, as `db lint` flagged.
- **REST and UI.** `GET W/artwork`, `POST W/artwork/matches` and `GET W/quotes/{id}/matches`. **Find artwork** appears on eligible quotations. A ranked match panel shows each image with its credit, rights badge, evidence link, five subscores, the "why" and the "watch" notes. An artwork library page lists what has been considered.

**Validation.**

- **CI** (all passing):
  - pgTAP: the Phase 4 suite covers default providers, eligibility and role gates, rights and threshold consistency for passes, restricted licenses, duplicate candidates, the 24-candidate cap, disabled providers, idempotency, the upsert and evidence trail, immutability and tenancy.
  - 26 unit tests on artwork: normalization, transport (allowlist, http, size, timeout, 429/5xx/403), interpretation and AI fallback, and ranker determinism, dedupe, cooldown and crop.
  - A browser journey: verify, then find artwork, then the ranked panel with public-domain wheat paintings, then the library, with axe checks.
- **Live check** (11 December 2026, one-off and not part of CI). AIC returned 12 candidates for a harvest quotation, and the top three (Monet's wheat stacks) passed every gate with eligible rights. Cleveland returned 10 CC0 works after the per-term fix. The AIC image service returns 403 to scripted clients unless they send the documented `AIC-User-Agent` header; with it, 1686 px images are served. The Phase 5 renderer must send that header and must not imitate a browser.
- **Calibration.** 38 labeled pairs on real metadata, including 6 deliberately misleading pairs and 2 rights failures. There are **zero rights false passes and zero misleading pairs accepted**, and both are asserted in tests. Agreement with the labels is **73.7%**, below the §4 target of 85%. Nine of the ten disagreements are conservative false rejects (two matched motifs score 65, under the semantic threshold of 75). The other is one false accept: fishing boats for a storm quotation, a weak pair rather than a misleading one. The labels are provisional, written by the implementer. They were not tuned against beyond one genuine bug fix, where department names had been classifying paintings as objects.

**Decisions introduced.**

- **Synchronous matching.** A match run executes inside the request with strict budgets (metadata only, 12 per provider, 8 s per provider, at most 24 candidates) until the job queue exists (Phase 9). It returns 201 with the run summary instead of a 202 job receipt.
- **Interpretation.** The lexicon interpreter is the default until an AI provider is benchmarked and configured.
- **Deferred duplicate detection.** Cross-provider perceptual-hash duplicates need image bytes and move to the Phase 5 renderer. Phase 4 catches duplicates by object ID and normalized title and artist metadata.
- **Destination cooldown.** The cooldown history arrives with publications (Phase 8); until then nothing counts as recently used.

**Outstanding before formal exit.**

- The maintainer reviews or replaces the calibration labels (`tests/fixtures/artwork/calibration.ts`).
- Either a model-assisted semantic scorer behind `lib/ai`, or a reviewed change to the semantic rubric, must reach at least 85% agreement without admitting any rights failure.
- Rollout is done: the migration is applied to staging and production (read-only checks match), `main` is at `afeb126`, and the production smoke passes (readiness 200, the artwork page redirects to sign-in, the artwork API returns 401).

**Next phase:** Phase 5, the poster generation engine.

**Objective and prerequisites.** Pair eligible quotes with meaningful reusable art using Phase 3 evidence and approved APIs.

**Scope, tasks and files.** Build `lib/artwork/`, `lib/ai/`, ranker, cache and rights migrations. Implement AIC then Cleveland, optional Met and Commons behind config. Capture license evidence and motif rationale and support deterministic query fallback.

**Deliverables, tests and exit.** ≥30 labeled pairs, ≥85% editor agreement and zero rights false passes. Verify crop availability, license conflict, duplicate artwork, rate limit and empty candidates. Risk is biased metadata or superficial keyword matches. Hold weak recommendations for review. Exit with stable versioned scoring and candidate fixture set.

### Phase 5 — Poster generation engine

**Status (12 December 2026): engine, schema and determinism gate deployed to production; live rendering awaits the Phase 9 worker broker.** Delivered:

- **`lib/rendering/`:**
  - **Templates.** A restricted, versioned template schema covering size, safe area, regions, font asset IDs, sizes and floors, line height, alignment, overlay limits, minimum contrast and watermark. It refuses regions outside the safe area, overlapping regions and floors above starting sizes. `fixture-square` v1 is an independently styled template implementing the pilot rules (1080 × 1080, 54 px safe area, quotation from 64 px down to a 36 px floor, attribution floor 24 px), accepted while pilot references are pending.
  - **Document builder.** It escapes every string, contains no scripts or remote URLs, and accepts artwork only as a data URL with `#RRGGBB` colours.
  - **Fonts.** OFL fonts come from pinned `@fontsource` packages (licence files included). The latin and latin-ext subsets are embedded with their `unicode-range` and each file's SHA-256 is recorded.
  - **Contrast.** WCAG luminance blending in sRGB finds the smallest overlay that brings 98% of the sampled quote, attribution and watermark pixels to at least 4.5:1. If the template's overlay limit isn't enough, the text-panel variant is used instead.
  - **Manifest.** Render manifest schema v1.
- **`workers/render/renderer.ts`:**
  - **Determinism.** Playwright Chromium is pinned, with a fixed 1080 px viewport at device scale 1, UTC, the en-US locale, reduced motion, determinism flags and an offline context. Every non-data request is aborted and counted.
  - **Layout.** Fonts and image decoding finish before measurement. An integer binary search finds the largest size that fits, never truncating. Overflow at the floor goes to review.
  - **Checks.** Missing glyphs are detected by fallback measurement. Crops are validated (centred by default) and upscaling beyond 1.25× is flagged.
  - **Output.** The DOM text and geometry are captured, the screenshot is a PNG, and the manifest records inputs, versions, fonts, layout decisions, warnings, status and output hash.
  - `pnpm render:poster <job.json> <out-dir>` renders offline from a job file.
- **Schema** (`20261215000000_posters.sql`):
  - `poster_templates`: every workspace gets the fixture template, which a unit test checks matches the TypeScript definition.
  - `generated_posters`: immutable, unique per render key, with QC status `pending` for Phase 6.
  - A private, PNG-only `posters` bucket (10 MB cap) that members can read and no user can write.
  - `register_generated_poster`, callable only by the worker identity. It requires a passing artwork match with eligible rights, a template and branding from the same workspace, an object path under the workspace prefix, the template's size, and a manifest whose output hash, size and zero network requests match. It is idempotent per render key.

**Validation.**

- **Render suite.** 36 tests run locally and in CI. They cover the seven fixtures (short dark, long light, punctuation, latin-ext accents, line breaks, busy contrast and wide crop): each is exactly 1080 × 1080, makes zero network requests, renders the verified text exactly, reaches at least 4.5:1 contrast, keeps type within its bounds, stays inside its regions and the safe area, and is light or dark as appropriate. They also cover overlong text (review at 36 px, never truncated), missing CJK glyphs (counted, review), upscaling (review), hostile markup (inert, no requests), crops outside the image (refused), missing fonts (a clear error) and invalid templates (refused), and check that repeated renders produce identical bytes.
- **Golden hashes.** In CI the suite runs inside the digest-pinned image `mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3…` and must reproduce the committed `tests/render/golden.json`. It does. I inspected the container output visually.
- **Database.** The pgTAP posters suite covers the template seed, the private bucket, members blocked from registering or writing, the worker gates (failing match, path, manifest, network, size), idempotency, immutability of QC status for members, and tenancy.
- **Unit.** Rendering unit tests cover contrast, document escaping, template rules and SQL/TypeScript template parity.

**Decisions introduced.**

- **No Pillow.** Browser canvas sampling and Chromium compositing cover every image operation needed.
- **Watermark contrast.** The watermark is included in contrast sampling.
- **No added quotation marks.** Rendered text is exactly the verified display text, and decorative marks belong to templates via CSS.
- **Credits off the image.** Artwork credit lines stay in the manifest and caption (AIC public-domain and CC0 works require none on the image).
- **Golden scope.** Golden pixels are claimed only in the pinned image; other machines are checked for run-to-run determinism.

**Outstanding.**

- **Rendering in the product.** A live render for a workspace (fetching the matched image with the documented `AIC-User-Agent` header, uploading to `posters`, registering) needs the Phase 9 worker broker for scoped credentials. Until then the engine runs offline in tests, CI and the CLI.
- **Pilot template.** The pilot template waits for approved Bruised Pilgrim references (§10).
- **Perceptual-hash duplicates.** Cross-provider duplicate detection by perceptual hash moves with the image fetch.
- **Rollout** is done: the migration is applied to staging and production, and read-only checks show no direct writes, no anon grants or function execution, RLS on every table, members unable to register posters and a private posters bucket. `main` is at `07b41aa`, and the production smoke passes.

**Next phase:** Phase 6, the quality assurance engine.

**Objective and prerequisites.** Produce repeatable, high-resolution compositions from Phase 4 matches, Phase 0 tokens where relevant and approved pilot references for the pilot template.

**Scope, tasks and files.** Add `lib/rendering/`, `templates/`, `workers/`, approved fonts and poster migrations. Define safe layout schema, adaptive typography, crop, contrast, watermark, manifest and private export. Add Pillow only for image operations that require it.

**Deliverables, tests and exit.** Exact 1080 × 1080 PNG fixtures for short/long quotations, punctuation, accented glyphs, missing fonts and high/low contrast. Repeated runs in the pinned image produce identical pixels, no network calls, and matching quote/credit text. Risk is browser font drift or missing references. Pin environment and accept independently styled fixture templates while pilot calibration waits. Exit with readable, licensed test assets.

### Phase 6 — Quality assurance engine

**Status (12 December 2026): complete and deployed to production** (automatic checks after renders wait for the Phase 9 worker broker). Delivered:

- **`lib/quality/gates.ts`** (`quality@1`, pure and deterministic):
  - **16 hard gates:**
    - **Output:** exact dimensions; zero network requests.
    - **Text:** the rendered DOM text equals the verified display text (NFC only; DOM is authoritative, OCR is not used), and the attribution equals the verified citation.
    - **Layout:** no quotation or attribution overflow; boxes inside their effective regions and the safe area; no collisions between quotation, attribution and watermark.
    - **Rendering:** no missing glyphs, contrast at or above the template minimum, upscaling at most 1.25×.
    - **Re-checked against current state:** quotation still eligible, rights still eligible (public domain or CC0), artwork match passed, quotation not already published to the destination, artwork outside the reuse cooldown.
  - **4 soft flags:** weak pairing (semantic score under 85), text-panel variant, quotation at its floor size, and rights evidence older than the policy allows.
  - **Verdicts:** `eligible`, `review` or `blocked`. Any hard failure blocks.
  - **Bounded regeneration:** `nextStep` allows at most two re-renders, and only when every hard failure is fixable by layout: contrast (force the text panel) or overflow (expand the quotation region within the safe area), plus the bounds and collision failures an overflow causes.
  - **Overrides:** `resolveFlags` clears soft flags only with evidence of at least 10 characters and never clears hard failures.
- **Renderer.** `adjustments` (force panel, expand quotation) are recorded in manifest v1 together with the effective regions. `workers/quality/pipeline.ts` runs render → gates → re-render within the budget and returns every attempt.
- **Schema** (`20261216000000_quality.sql`):
  - Append-only `poster_quality_checks` (one row per attempt, attempts 0–2, the verdict must follow from the failures) and `poster_flag_resolutions`.
  - `record_quality_check` is worker-only. It refuses reports for other bytes, unknown gate names and inconsistent verdicts, and sets `qc_status` to passed, review or failed.
  - `resolve_quality_flag` lets editors resolve soft flags on the latest check. It refuses hard gates with `hard_gate_not_overridable` and refuses soft flags on blocked posters. A poster passes only when every flag is resolved.
  - **Security forward fix.** Each earlier migration re-granted execution on every function before revoking only its own internal functions, which re-exposed internal functions revoked earlier. This was never reachable over the Data API, because `private` isn't exposed. One explicit revoke list now covers every internal and worker-only function, and pgTAP asserts none is executable by signed-in users.
- **API.** `GET W/posters/{id}` returns the poster, its latest check with resolutions, and a five-minute signed preview URL. `POST W/posters/{id}/flags` resolves a soft flag with evidence.

**Validation (CI, all passing).**

- **Fault injection.** 17 fixtures cover clean, clipping, text mismatch, punctuation mismatch, wrong attribution, low contrast, invalid rights, duplicate quotation, recent artwork, poor pairing, failed pairing, a quotation no longer eligible, missing glyphs, network requests, upscaling, panel at floor size, and stale rights. Each writes a report, and CI uploads them as the `quality-reports` artifact (17 files). Further tests cover regeneration bounds and fixability, and overrides refused for hard gates or missing evidence.
- **Real renders.** Render-pipeline tests in the pinned image: a clean poster is eligible on the first attempt; a real overflow is fixed by the first re-render (expanded region); hopeless text stops after exactly attempts 0, 1 and 2 with `rerender_budget_exhausted` and is never truncated; forcing the panel keeps contrast at or above 4.5:1. The golden pixel hashes are unchanged.
- **pgTAP.** The quality suite covers worker-only recording, the byte, gate and verdict integrity checks, the attempt bound, qc_status transitions, viewer denial, hard gates refused even for owners, blocked posters staying blocked, evidence requirements, single resolution, no direct status writes, tenancy, and the internal-function privileges.
- **Unit.** 220 tests in total.

**Decisions introduced.**

- **No OCR.** DOM comparison is authoritative, and an advisory OCR check can be added later without changing verdicts.
- **No rights override.** Stale rights evidence is a soft flag in review, but ineligible rights are a hard failure.
- **Destination history.** The duplicate and cooldown gates take destination history as input; real history arrives with publications in Phase 8.

**Outstanding.**

- Running the gates automatically after each render needs the Phase 9 worker broker, the same dependency as Phase 5.
- **Rollout** is done: the migration is applied to staging and production. Read-only checks show no direct writes, no anon grants or function execution, RLS on every table, and zero internal functions executable by signed-in users (the forward fix is live). `main` is at `bd92149`, and the production smoke passes.

**Next phase:** Phase 7, the content management dashboard.

**Objective and prerequisites.** Make all Phase 5 poster revisions eligible, rejected or reviewable under explicit criteria.

**Scope, tasks and files.** Implement `lib/quality/`, structured manifests, layout and contrast metrics, quote/rights/semantic/duplicate gates, review verdicts and bounded regeneration.

**Deliverables, tests and exit.** Fixtures inject clipping, mismatch, wrong attribution, low contrast, invalid rights, duplicate and poor pairing. All hard failures block approval eligibility. A retry stops at defined bounds and editorial overrides cannot bypass hard gates. Risk is false OCR alerts. DOM comparison remains authoritative for text and OCR remains advisory. Exit with a report for each fixture.

### Phase 7 — Content management dashboard

**Status (12 December 2026): complete and deployed to production.** In-app renders run with the local worker (`pnpm worker:posters`) in local and CI environments only; production execution waits for the Phase 9 worker broker. Delivered:

- **Pages** (all under `/w/:slug`, server-rendered from the same services as the REST handlers):
  - **Overview** adds the next slot, posters needing review, ready drafts and recent renders.
  - **Studio** is a three-step form: an eligible quotation, one of its passing rights-eligible matches (with thumbnail, credit and score), then template and crop focus. It queues a render and opens the posters page.
  - **Posters** lists revisions with a status filter (ready, needs review, blocked) and cursor pagination, above the render status list.
  - **Preview/editor** shows the five-minute signed preview, the latest quality check (blocking failures, soft flags with inline evidence forms), crop, adjustments and renderer, and re-renders with another crop focus as a new revision.
  - **Queue** lists quality-passed revisions at their exact revision. Publishers see a disabled Approve button until Phase 8 connects a Page.
  - **Calendar** lists the next 14 slots from `policy.publishing.schedules` in each schedule's zone (DST-aware, `lib/calendar/slots.ts`).
  - **History** has its first-post empty state until Phase 8 receipts exist.
  - **Account** adds sign-out on every device and a JSON export of the profile and memberships.
  - **Fixture publishing status.** Every publishing view shows "Publishing off" and that no account is connected.
- **States.** A workspace `loading.tsx` skeleton (reduced motion respected), a focused `error.tsx` with retry and reference, an empty state with a first action on every list, and inline form errors.
- **Navigation.** Tabs on wide screens collapse to a labelled disclosure below 768 px; settings have their own sub-navigation.
- **Run status.** `components/posters/run-status.tsx` polls `GET W/jobs` with backoff (2 s growing to 15 s, 30 s on errors), pauses in hidden tabs, resumes on focus, announces finished runs politely and refreshes server data.
- **Schema** (`20261217000000_poster_runs.sql`):
  - `request_poster_render` (editor) checks the match passed with eligible rights, that the quotation is still eligible **with the same verification** (a re-verified quotation invalidates older matches: stale approvals are refused with `quote_not_eligible`), an enabled template, and at most 10 pending renders per workspace. It snapshots match, template, branding, verification and focus. The same request key and body return the same run; a different body is `409 idempotency_conflict`.
  - `claim_poster_run` and `finish_poster_run` are worker-only. Claims use `FOR UPDATE SKIP LOCKED`; a run whose worker vanished is reclaimed after 15 minutes, up to three attempts.
- **Forward fix** (`20261217000100_worker_overview_grant.sql`): the worker reads the security-invoker `quotation_overview`, so it also needs SELECT on `quotation_sources`; pgTAP now checks every relation the worker reads.
- **Worker.** `workers/posters/process.ts` loads the snapshot, fetches the artwork from allowlisted museum hosts (20 MB cap, signature check; synthetic images in `test`), renders with the quality gates, uploads to the private bucket, registers the poster and records the check. `workers/drain-posters.ts` refuses non-local URLs and environments other than `local` and `test`.
- **API.** `GET/POST W/posters` (202 job receipt), `GET W/jobs`, `GET W/jobs/{id}`, `GET /me/export`.

**Validation (CI, all passing).** Unit: 232 tests, including slots across DST and gaps, crop focus, attribution, request validation, and loading each worker entry point under plain Node. Render: 40 tests in the pinned image, golden hashes unchanged. pgTAP `08_poster_runs`: role and tenancy, validation, idempotency, stale verification, worker protocol, reclaim, pending budget, privileges, and every relation the worker reads. Integration: 34. Browser: 42 passed, including the database journey `tests/e2e/dashboard.spec.ts` (empty states, approve → find artwork → Studio by keyboard → worker render → announced completion → flag resolution → publisher queue → viewer controls and API denial → 375 px navigation).

**Fixes found by the journey.** Node's strip-only TypeScript rejected parameter properties and the `@/` alias in modules the worker loads; both were replaced, and a unit test now loads each worker entry point. The worker lacked SELECT on `quotation_sources` behind the security-invoker overview view; the forward-fix migration adds it.

**Decisions introduced.**

- **Minimal render queue now, broker later.** `pipeline_runs` gains `claimed_at`, `finished_at` and `attempt`; Phase 9 swaps the claim/finish RPCs for leased background jobs behind the worker broker without changing the request contract.
- **Account deletion deferred to Phase 9.** Deleting an Auth user needs the server-side broker; the account page says so.
- **Schedules read from policy.** Schedule editing arrives with publishing connections in Phase 8.

**Outstanding.** Production rendering needs the Phase 9 worker broker.

- **Rollout** is done: both migrations are applied to staging and production. Read-only checks show no direct writes, no anon grants, RLS on every table, `claim_poster_run` not executable by signed-in users, and the same function exposure as before the phase (only the existing RLS helpers in the unexposed `private` schema, plus the public readiness probe). The preview and production return readiness 200, 401 from `/api/v1/workspaces` and `/api/v1/me/export` when signed out, and redirect the new pages to sign-in. `main` is at `5f5de71`.

**Next phase:** Phase 8, Facebook publishing.


**Objective and prerequisites.** Give editors a full workspace workflow after Phases 2–6.

**Scope, tasks and files.** Build `app/(workspace)/`, route handlers and reusable library/detail/form components. Implement §8 overview, libraries, studio, preview/editor, calendar, queue, history, account and workspace settings with fixture publishing status.

**Deliverables, tests and exit.** At 375 px and desktop, an editor can navigate from approved quote to poster revision and a publisher can review a draft. Test keyboard flow, announced statuses, failed requests, empty data, pagination and role controls. Risk is stale approvals or unresponsive large datasets. Invalidate on revision changes and paginate. Exit when the documented page matrix is exercised.

### Phase 8 — Facebook publishing

**Objective and prerequisites.** Validate the official Facebook Pages adapter using Phase 6 gates, Phase 7 approval controls and Meta access.

**Scope, tasks and files.** Implement `lib/publishing/facebook/`, OAuth handlers and broker, credential encryption, captions/credits, permissions, idempotent send ledger, receipt synchronization and manual Group sharing. Pin supported Graph version from a staging spike.

**Deliverables, tests and exit.** Fake adapter passes timeout, permission, revoked token and duplicate-send tests. Test Page records a single photo, receipt ID and any available permalink, and manual mode requires exact approval. Verify scope and App Review status with report. Risk is restriction or uncertain success. Keep production disabled until Meta access and reconciliation acceptance are verified.

### Phase 9 — Autonomous automation

**Objective and prerequisites.** Schedule and safely run the pilot after Phase 8 and reliability validation.

**Scope, tasks and files.** Add Cron migrations, `supabase/functions/` dispatcher, scoped worker broker, Actions drain workflow, queue/recovery, alerts and emergency controls. Implement all four modes, prep lead and deadlines.

**Deliverables, tests and exit.** Run seven staging windows with zero duplicates and all outcomes explained. Test daylight saving transitions, concurrent workers, crash between outbound request and receipt, delayed wake, retry exhaustion, denied send, emergency stop and budget caps. Any unexplained or timed-out send blocks autonomy. Risk is Actions latency. Move to persistent Docker worker if due-window test fails. Exit with operator runbook and approval to switch modes.

### Phase 10 — Testing, security and optimization

**Objective and prerequisites.** Harden Phase 9 baseline for external operators.

**Scope, tasks and files.** Extend `tests/` for units, DB integration/RLS, API contracts, auth, E2E, visual regression, accessibility, load, CI supply-chain and secret scanning. Validate redaction, OAuth replay/state, SSRF prevention, retention, restore, key rotation and failure recovery.

**Deliverables, tests and exit.** Two-tenant negative suite, browser journeys, render snapshots, provider failures and restore simulation pass. Verify documented performance targets, no unresolved critical/high security findings, audit of job identity and action pins, and zero known critical accessibility violations. Risk is prod/staging behavioral drift. Compare access and runtime in a launch checklist and rehearse rollback. Exit with reviewed evidence.

### Phase 11 — Open-source release

**Objective and prerequisites.** Make the platform installable and extensible after Phase 10, with distribution and privacy decisions recorded.

**Scope, tasks and files.** Assess MIT for original project code and separate third-party licenses. Add `LICENSE`, notices, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, install and CLI/Docker instructions, safe env template, release process, SemVer and migration policy, sample secular/public-domain fixture workspace and extension guide. Document optional provider keys, API permissions, pricing and upgrade paths.

**Deliverables, tests and exit.** A clean external checkout can run the non-pilot sample without Meta, generate one compliant fixture poster and demonstrate dry-run publishing. Verify container and local setup, docs links, notices and reproducible tagged release from reviewed main. Risk is leaking live assets or settings. Audit source and fixtures for credentials and redistribution rights. Exit when public documentation and support/security intake are available.

## 12. Proposed repository layout

```text
VerbumArt/
  .agents/skills/             editorial capability guides and development fixtures
  .github/workflows/          CI, protected worker and release workflows
  app/                        App Router pages and API handlers
  components/                 reusable UI and workspace components
  lib/
    ai/ artwork/ quotes/      provider contracts and adapters
    rendering/ quality/       deterministic render and validation
    publishing/ supabase/     platform adapters and data services
  workers/                    portable job runner
  supabase/migrations/        schema, RLS, queue and Cron
  supabase/functions/         dispatch and scoped worker-side services
  profiles/the-bruised-pilgrim/
  templates/
  assets/                     branding, references and fonts
  public/
  tests/
  docs/BRAND_GUIDELINES.md
  MASTER_PLAN.md
  AGENTS.md
  README.md
  .env.example
  LICENSE
```

Create directories as their owning phase uses them. Keep cross-cutting changes and decision records in this plan. Define versioned config and job contracts alongside their implementation, linked back here. Update the README as features become available.
