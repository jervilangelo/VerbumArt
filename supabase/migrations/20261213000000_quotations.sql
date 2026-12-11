-- Phase 3 · quotation sources, authors, quotation revisions and verifications.
--
-- Contract: MASTER_PLAN §3 (quote-researcher, quote-verifier), §4 (discovery and verification
-- rules) and §5 (tables). Same principles as the Phase 2 migration: deny by default, SELECT under
-- RLS for members, every write through a definer RPC that checks role, tenant and state.
-- Quotations are immutable revisions; verifications are append-only evidence.

-- ---------------------------------------------------------------------------------------------
-- Text fingerprint (§4.2): NFC, typographic punctuation folded, whitespace collapsed, case folded,
-- surrounding quotation marks removed. For duplicate detection only; display text is never
-- normalized. lib/quotes/normalize.ts implements the same function; integration tests compare them.
-- ---------------------------------------------------------------------------------------------

create function private.quote_fingerprint_text(p_text text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select lower(
    btrim(
      regexp_replace(
        translate(
          replace(normalize(p_text, NFC), U&'\2026', '...'),
          -- smart quotes, primes and guillemets → straight; dashes and hyphen variants → '-';
          -- non-breaking and narrow spaces → space.
          -- 5 single-quote forms, 7 double-quote forms, 7 dash forms, 5 space forms (positional map)
          U&'\2018\2019\201A\201B\2032' || U&'\201C\201D\201E\201F\2033\00AB\00BB'
            || U&'\2010\2011\2012\2013\2014\2015\2212' || U&'\00A0\2007\2009\200A\202F',
          repeat('''', 5) || repeat('"', 7) || repeat('-', 7) || repeat(' ', 5)
        ),
        '\s+', ' ', 'g'
      ),
      ' "'''
    )
  );
$$;

create function private.quote_fingerprint(p_text text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select encode(extensions.digest(convert_to(private.quote_fingerprint_text(p_text), 'UTF8'), 'sha256'), 'hex');
$$;

-- Author identity keys: NFC, case folded, whitespace collapsed, periods and commas removed.
-- Exact keys only; uncertain matches are never merged (§4.2).
create function private.author_key(p_name text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select lower(btrim(regexp_replace(regexp_replace(normalize(p_name, NFC), '[.,]', ' ', 'g'), '\s+', ' ', 'g')));
$$;

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.quotation_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  adapter text not null check (adapter in ('manual', 'fixture', 'puritan-paperbacks')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  base_url text check (base_url is null or (base_url ~ '^https://' and char_length(base_url) <= 512)),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  access_mode text not null default 'manual' check (access_mode in ('manual', 'feed', 'api', 'permitted_automation')),
  -- {automatedAccess, reuse: 'unknown'|'granted'|'denied', evidenceUrl?, notes?}
  permissions jsonb not null default '{"automatedAccess": "unknown", "reuse": "unknown"}'::jsonb
    check (jsonb_typeof(permissions) = 'object'),
  checked_at timestamptz,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (workspace_id, name),
  unique (workspace_id, id),
  -- §4.1: automated access modes require recorded permission.
  check (access_mode = 'manual' or permissions ->> 'automatedAccess' = 'granted')
);
create index quotation_sources_enabled_idx on public.quotation_sources (workspace_id, enabled);

create table public.authors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 160),
  identity_key text not null check (char_length(identity_key) between 1 and 160),
  aliases jsonb not null default '[]'::jsonb check (jsonb_typeof(aliases) = 'array'),
  birth_year integer check (birth_year is null or birth_year between -3000 and 2100),
  death_year integer check (death_year is null or death_year between -3000 and 2100),
  authority_url text check (authority_url is null or (authority_url ~ '^https://' and char_length(authority_url) <= 512)),
  created_at timestamptz not null default now(),
  unique (workspace_id, identity_key),
  unique (workspace_id, id)
);

create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  source_id uuid not null,
  author_id uuid,
  claimed_author text not null check (char_length(btrim(claimed_author)) between 1 and 160),
  external_key text check (external_key is null or char_length(external_key) <= 200),
  source_url text check (source_url is null or (source_url ~ '^https?://' and char_length(source_url) <= 1024)),
  raw_text text not null check (char_length(raw_text) between 1 and 2000),
  normalized_hash text not null check (normalized_hash ~ '^[0-9a-f]{64}$'),
  work text check (work is null or char_length(work) <= 300),
  edition text check (edition is null or char_length(edition) <= 300),
  locator text check (locator is null or char_length(locator) <= 120),
  language text not null default 'en' check (language ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  topics jsonb not null default '[]'::jsonb check (jsonb_typeof(topics) = 'array'),
  supersedes_id uuid,
  retrieved_at timestamptz not null default now(),
  retired_at timestamptz,
  retired_reason text check (retired_reason is null or char_length(retired_reason) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, source_id) references public.quotation_sources (workspace_id, id),
  foreign key (workspace_id, author_id) references public.authors (workspace_id, id),
  foreign key (workspace_id, supersedes_id) references public.quotations (workspace_id, id),
  check ((retired_at is null) = (retired_reason is null))
);
-- Re-importing the same external record from a source is idempotent for root revisions.
create unique index quotations_root_external_key on public.quotations (workspace_id, source_id, external_key)
  where supersedes_id is null and external_key is not null;
create unique index quotations_single_successor on public.quotations (workspace_id, supersedes_id)
  where supersedes_id is not null;
create index quotations_hash_idx on public.quotations (workspace_id, normalized_hash);
create index quotations_created_idx on public.quotations (workspace_id, created_at desc, id desc);
create index quotations_source_idx on public.quotations (workspace_id, source_id);
create index quotations_author_idx on public.quotations (workspace_id, author_id);
create index quotations_creator_idx on public.quotations (created_by);

create table public.quotation_verifications (
  id uuid primary key default gen_random_uuid(),
  -- Monotonic insertion order: "latest" must be unambiguous even within one transaction.
  seq bigint generated always as identity,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  quote_id uuid not null,
  status text not null check (status in ('verified_exact', 'verified_edited', 'paraphrase', 'unverified', 'misattributed', 'disputed')),
  display_text text check (display_text is null or char_length(display_text) between 1 and 2000),
  -- {author, authorConfirmed, work, edition:{title, publisher?, year?, translator?, translation, modernized}, locator, derivativeRightsCleared?}
  resolved_citation jsonb not null default '{}'::jsonb check (jsonb_typeof(resolved_citation) = 'object'),
  -- {excerpt?, excerptSha256?, evidenceUrl?, comparison:{method, similarity}, rationale}
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  reuse_status text not null check (reuse_status in ('cleared', 'pending', 'restricted', 'unknown')),
  scope jsonb not null default '{}'::jsonb check (jsonb_typeof(scope) = 'object'),
  checked_at timestamptz not null default now(),
  reviewer_id uuid references public.profiles (id) on delete set null,
  verifier_version text not null check (char_length(verifier_version) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, quote_id) references public.quotations (workspace_id, id),
  check (status not in ('verified_exact', 'verified_edited') or display_text is not null)
);
create index quotation_verifications_quote_idx on public.quotation_verifications (workspace_id, quote_id, seq desc);
create index quotation_verifications_reviewer_idx on public.quotation_verifications (reviewer_id);

create trigger quotation_sources_touch before update on public.quotation_sources
  for each row execute function private.touch_updated_at();

-- Every workspace starts with a manual-entry source (§4.1: begin with manually submitted citations).
create function private.create_default_sources()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.quotation_sources (workspace_id, adapter, name, access_mode)
  values (new.id, 'manual', 'Manual entry', 'manual')
  on conflict (workspace_id, name) do nothing;
  return new;
end;
$$;

create trigger workspaces_default_sources
  after insert on public.workspaces
  for each row execute function private.create_default_sources();

insert into public.quotation_sources (workspace_id, adapter, name, access_mode)
select id, 'manual', 'Manual entry', 'manual' from public.workspaces
on conflict (workspace_id, name) do nothing;

-- ---------------------------------------------------------------------------------------------
-- Selection eligibility (§4.3): only exact, cleared, fully cited, current quotations are eligible
-- for automatic selection. Reason codes mirror lib/quotes/eligibility.ts.
-- ---------------------------------------------------------------------------------------------

create view public.quotation_overview
with (security_invoker = true)
as
with latest as (
  select distinct on (v.quote_id) v.*
  from public.quotation_verifications v
  order by v.quote_id, v.seq desc
)
select
  q.id,
  q.workspace_id,
  q.source_id,
  q.author_id,
  q.claimed_author,
  q.raw_text,
  q.normalized_hash,
  q.work,
  q.edition,
  q.locator,
  q.language,
  q.topics,
  q.supersedes_id,
  q.retired_at,
  q.created_at,
  l.id as verification_id,
  l.status as verification_status,
  l.reuse_status,
  l.display_text,
  l.checked_at as verified_at,
  reasons.codes as block_reasons,
  cardinality(reasons.codes) = 0 as eligible
from public.quotations q
join public.quotation_sources s on s.workspace_id = q.workspace_id and s.id = q.source_id
left join latest l on l.quote_id = q.id
cross join lateral (
  select array_remove(array[
    case when q.retired_at is not null and q.retired_reason <> 'superseded' then 'retired' end,
    case when exists (select 1 from public.quotations n where n.workspace_id = q.workspace_id and n.supersedes_id = q.id) then 'superseded' end,
    case when not s.enabled then 'source_disabled' end,
    case when l.id is null then 'unverified'
         when l.status <> 'verified_exact' then 'status_' || l.status end,
    case when l.id is not null and l.reuse_status <> 'cleared' then 'reuse_' || l.reuse_status end,
    case when l.id is not null and coalesce(btrim(l.resolved_citation ->> 'locator'), '') = '' then 'missing_locator' end,
    case when l.id is not null and coalesce(btrim(l.resolved_citation #>> '{edition,title}'), '') = '' then 'unknown_edition' end,
    case when l.id is not null and coalesce(l.resolved_citation ->> 'authorConfirmed', 'false') <> 'true' then 'author_unconfirmed' end,
    case when l.id is not null
          and (coalesce(l.resolved_citation #>> '{edition,translation}', 'false') = 'true'
               or coalesce(l.resolved_citation #>> '{edition,modernized}', 'false') = 'true')
          and coalesce(l.resolved_citation ->> 'derivativeRightsCleared', 'false') <> 'true'
         then 'derivative_rights_review' end
  ]::text[], null) as codes
) reasons;

comment on view public.quotation_overview is
  'Quotations with their latest verification and selection eligibility. Block reasons mirror lib/quotes/eligibility.ts.';

-- ---------------------------------------------------------------------------------------------
-- Row level security and grants
-- ---------------------------------------------------------------------------------------------

alter table public.quotation_sources enable row level security;
alter table public.authors enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_verifications enable row level security;

revoke all on table public.quotation_sources, public.authors, public.quotations, public.quotation_verifications,
  public.quotation_overview
from anon, authenticated;

grant select on table public.quotation_sources, public.authors, public.quotations, public.quotation_verifications,
  public.quotation_overview
to authenticated;

create policy quotation_sources_select on public.quotation_sources for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy authors_select on public.authors for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy quotations_select on public.quotations for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy quotation_verifications_select on public.quotation_verifications for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));

-- ---------------------------------------------------------------------------------------------
-- RPC helpers
-- ---------------------------------------------------------------------------------------------

create function private.validate_permissions(p_permissions jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(p_permissions) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_permissions) k where k not in ('automatedAccess', 'reuse', 'evidenceUrl', 'notes'))
     or coalesce(p_permissions ->> 'automatedAccess', '') not in ('unknown', 'granted', 'denied')
     or coalesce(p_permissions ->> 'reuse', '') not in ('unknown', 'granted', 'denied')
     or (p_permissions ? 'evidenceUrl' and coalesce(p_permissions ->> 'evidenceUrl', '') !~ '^https://')
     or char_length(coalesce(p_permissions ->> 'notes', '')) > 1000 then
    perform private.api_error(422, 'invalid_permissions', 'Record automated access and reuse as unknown, granted or denied.');
  end if;
end;
$$;

create function private.validate_topics(p_topics jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(p_topics) <> 'array' or jsonb_array_length(p_topics) > 10
     or exists (
       select 1 from jsonb_array_elements(p_topics) t
       where jsonb_typeof(t) <> 'string' or (t #>> '{}') !~ '^[a-z][a-z0-9 -]{0,39}$'
     ) then
    perform private.api_error(422, 'invalid_topics', 'Use up to 10 lowercase topics.');
  end if;
end;
$$;

create function private.resolve_author(p_workspace_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := private.author_key(p_name);
  v_id uuid;
begin
  select id into v_id from public.authors
  where workspace_id = p_workspace_id and (identity_key = v_key or aliases ? v_key)
  order by identity_key = v_key desc
  limit 1;
  if v_id is null then
    insert into public.authors (workspace_id, display_name, identity_key)
    values (p_workspace_id, btrim(p_name), v_key)
    on conflict (workspace_id, identity_key) do update set display_name = public.authors.display_name
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- RPCs: sources (admin)
-- ---------------------------------------------------------------------------------------------

create function public.create_quotation_source(
  p_workspace_id uuid,
  p_name text,
  p_adapter text,
  p_base_url text,
  p_access_mode text,
  p_permissions jsonb
)
returns public.quotation_sources
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source public.quotation_sources;
begin
  perform private.lock_workspace_for(p_workspace_id, 'admin');
  perform private.validate_permissions(p_permissions);
  if p_adapter is null or p_adapter not in ('manual', 'fixture', 'puritan-paperbacks') then
    perform private.api_error(422, 'invalid_adapter', 'Choose a supported source adapter.');
  end if;
  if p_access_mode is null or p_access_mode not in ('manual', 'feed', 'api', 'permitted_automation') then
    perform private.api_error(422, 'invalid_access_mode', 'Choose manual, feed, API or permitted automation.');
  end if;
  if p_access_mode <> 'manual' and p_permissions ->> 'automatedAccess' <> 'granted' then
    perform private.api_error(422, 'access_not_permitted', 'Automated access needs recorded permission from the source.');
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 80 then
    perform private.api_error(422, 'invalid_name', 'Name must be 1 to 80 characters.');
  end if;
  if p_base_url is not null and (p_base_url !~ '^https://' or char_length(p_base_url) > 512) then
    perform private.api_error(422, 'invalid_url', 'Use an https:// address.');
  end if;

  begin
    insert into public.quotation_sources (workspace_id, adapter, name, base_url, access_mode, permissions, checked_at)
    values (p_workspace_id, p_adapter, btrim(p_name), p_base_url, p_access_mode, p_permissions, now())
    returning * into v_source;
  exception when unique_violation then
    perform private.api_error(409, 'source_exists', 'A source with that name already exists.');
  end;

  perform private.audit(p_workspace_id, 'source.created', 'security',
    jsonb_build_object('sourceId', v_source.id, 'adapter', v_source.adapter, 'accessMode', v_source.access_mode));
  return v_source;
end;
$$;

create function public.update_quotation_source(
  p_source_id uuid,
  p_expected_version integer,
  p_name text,
  p_base_url text,
  p_access_mode text,
  p_permissions jsonb,
  p_enabled boolean
)
returns public.quotation_sources
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source public.quotation_sources;
begin
  perform private.require_user();
  select * into v_source from public.quotation_sources where id = p_source_id;
  if not found then
    perform private.api_error(404, 'source_not_found', 'No such source.');
  end if;
  perform private.lock_workspace_for(v_source.workspace_id, 'admin');
  perform private.validate_permissions(p_permissions);

  select * into v_source from public.quotation_sources where id = p_source_id for update;
  if v_source.version <> p_expected_version then
    perform private.api_error(409, 'version_conflict', 'The source changed since it was loaded.');
  end if;
  if p_access_mode is null or p_access_mode not in ('manual', 'feed', 'api', 'permitted_automation') then
    perform private.api_error(422, 'invalid_access_mode', 'Choose manual, feed, API or permitted automation.');
  end if;
  if p_access_mode <> 'manual' and p_permissions ->> 'automatedAccess' <> 'granted' then
    perform private.api_error(422, 'access_not_permitted', 'Automated access needs recorded permission from the source.');
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 80 then
    perform private.api_error(422, 'invalid_name', 'Name must be 1 to 80 characters.');
  end if;
  if p_base_url is not null and (p_base_url !~ '^https://' or char_length(p_base_url) > 512) then
    perform private.api_error(422, 'invalid_url', 'Use an https:// address.');
  end if;

  begin
    update public.quotation_sources
    set name = btrim(p_name), base_url = p_base_url, access_mode = p_access_mode, permissions = p_permissions,
        enabled = coalesce(p_enabled, enabled), checked_at = now(), version = version + 1
    where id = p_source_id
    returning * into v_source;
  exception when unique_violation then
    perform private.api_error(409, 'source_exists', 'A source with that name already exists.');
  end;

  perform private.audit(v_source.workspace_id, 'source.updated', 'security',
    jsonb_build_object('sourceId', v_source.id, 'accessMode', v_source.access_mode, 'enabled', v_source.enabled,
      'permissions', v_source.permissions - 'notes'));
  return v_source;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- RPCs: quotations (editor)
-- ---------------------------------------------------------------------------------------------

create function private.insert_quotation(
  p_workspace_id uuid,
  p_source_id uuid,
  p_raw_text text,
  p_claimed_author text,
  p_work text,
  p_edition text,
  p_locator text,
  p_source_url text,
  p_external_key text,
  p_language text,
  p_topics jsonb,
  p_supersedes_id uuid,
  p_retrieved_at timestamptz
)
returns public.quotations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotations;
begin
  if p_raw_text is null or char_length(btrim(p_raw_text)) = 0 or char_length(p_raw_text) > 2000 then
    perform private.api_error(422, 'invalid_text', 'Quotation text must be 1 to 2000 characters.');
  end if;
  if p_claimed_author is null or char_length(btrim(p_claimed_author)) not between 1 and 160 then
    perform private.api_error(422, 'invalid_author', 'Enter the author as cited.');
  end if;
  if p_source_url is not null and (p_source_url !~ '^https?://' or char_length(p_source_url) > 1024) then
    perform private.api_error(422, 'invalid_url', 'Use an http(s) address.');
  end if;
  if coalesce(p_language, 'en') !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' then
    perform private.api_error(422, 'invalid_language', 'Use a language tag such as en.');
  end if;
  perform private.validate_topics(coalesce(p_topics, '[]'::jsonb));

  if not exists (
    select 1 from public.quotation_sources s where s.workspace_id = p_workspace_id and s.id = p_source_id and s.enabled
  ) then
    perform private.api_error(422, 'source_unavailable', 'Choose an enabled source in this workspace.');
  end if;

  begin
    insert into public.quotations (
      workspace_id, source_id, author_id, claimed_author, external_key, source_url, raw_text, normalized_hash,
      work, edition, locator, language, topics, supersedes_id, retrieved_at, created_by
    ) values (
      p_workspace_id, p_source_id, private.resolve_author(p_workspace_id, p_claimed_author), btrim(p_claimed_author),
      nullif(btrim(p_external_key), ''), nullif(btrim(p_source_url), ''), p_raw_text, private.quote_fingerprint(p_raw_text),
      nullif(btrim(p_work), ''), nullif(btrim(p_edition), ''), nullif(btrim(p_locator), ''), coalesce(p_language, 'en'),
      coalesce(p_topics, '[]'::jsonb), p_supersedes_id, coalesce(p_retrieved_at, now()), auth.uid()
    )
    returning * into v_quote;
  exception when unique_violation then
    perform private.api_error(409, 'already_imported', 'This source record was already imported.');
  end;
  return v_quote;
end;
$$;

create function public.create_quotation(
  p_workspace_id uuid,
  p_source_id uuid,
  p_raw_text text,
  p_claimed_author text,
  p_work text default null,
  p_edition text default null,
  p_locator text default null,
  p_source_url text default null,
  p_external_key text default null,
  p_language text default 'en',
  p_topics jsonb default '[]'::jsonb,
  p_retrieved_at timestamptz default null
)
returns public.quotations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotations;
begin
  perform private.lock_workspace_for(p_workspace_id, 'editor');
  v_quote := private.insert_quotation(p_workspace_id, p_source_id, p_raw_text, p_claimed_author, p_work, p_edition,
    p_locator, p_source_url, p_external_key, p_language, p_topics, null, p_retrieved_at);
  perform private.audit(p_workspace_id, 'quote.created', 'info',
    jsonb_build_object('quoteId', v_quote.id, 'sourceId', v_quote.source_id, 'hash', v_quote.normalized_hash));
  return v_quote;
end;
$$;

-- Edits create a new revision linked to the previous one, which keeps its evidence (§5).
create function public.revise_quotation(
  p_quote_id uuid,
  p_raw_text text,
  p_claimed_author text,
  p_work text default null,
  p_edition text default null,
  p_locator text default null,
  p_source_url text default null,
  p_language text default 'en',
  p_topics jsonb default '[]'::jsonb
)
returns public.quotations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.quotations;
  v_new public.quotations;
begin
  perform private.require_user();
  select * into v_old from public.quotations where id = p_quote_id;
  if not found then
    perform private.api_error(404, 'quote_not_found', 'No such quotation.');
  end if;
  perform private.lock_workspace_for(v_old.workspace_id, 'editor');

  select * into v_old from public.quotations where id = p_quote_id for update;
  if v_old.retired_at is not null
     or exists (select 1 from public.quotations n where n.workspace_id = v_old.workspace_id and n.supersedes_id = v_old.id) then
    perform private.api_error(409, 'not_current', 'Only the current revision of a quotation can be revised.');
  end if;

  v_new := private.insert_quotation(v_old.workspace_id, v_old.source_id, p_raw_text, p_claimed_author, p_work, p_edition,
    p_locator, coalesce(p_source_url, v_old.source_url), v_old.external_key, p_language, p_topics, v_old.id, v_old.retrieved_at);

  update public.quotations set retired_at = now(), retired_reason = 'superseded' where id = v_old.id;

  perform private.audit(v_old.workspace_id, 'quote.revised', 'info',
    jsonb_build_object('quoteId', v_new.id, 'supersedes', v_old.id));
  return v_new;
end;
$$;

create function public.retire_quotation(p_quote_id uuid, p_reason text)
returns public.quotations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotations;
begin
  perform private.require_user();
  select * into v_quote from public.quotations where id = p_quote_id;
  if not found then
    perform private.api_error(404, 'quote_not_found', 'No such quotation.');
  end if;
  perform private.lock_workspace_for(v_quote.workspace_id, 'editor');
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 300 or btrim(p_reason) = 'superseded' then
    perform private.api_error(422, 'invalid_reason', 'Give a short reason for retiring the quotation.');
  end if;

  update public.quotations set retired_at = now(), retired_reason = btrim(p_reason)
  where id = p_quote_id and retired_at is null
  returning * into v_quote;
  if not found then
    perform private.api_error(409, 'already_retired', 'This quotation is already retired.');
  end if;

  perform private.audit(v_quote.workspace_id, 'quote.retired', 'info', jsonb_build_object('quoteId', p_quote_id));
  return v_quote;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- RPCs: verifications (editor, append-only)
-- ---------------------------------------------------------------------------------------------

create function public.record_quote_verification(
  p_quote_id uuid,
  p_status text,
  p_display_text text,
  p_citation jsonb,
  p_evidence jsonb,
  p_reuse_status text,
  p_scope jsonb,
  p_verifier_version text
)
returns public.quotation_verifications
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotations;
  v_verification public.quotation_verifications;
  v_excerpt text := p_evidence ->> 'excerpt';
begin
  perform private.require_user();
  select * into v_quote from public.quotations where id = p_quote_id;
  if not found then
    perform private.api_error(404, 'quote_not_found', 'No such quotation.');
  end if;
  perform private.lock_workspace_for(v_quote.workspace_id, 'editor');

  if v_quote.retired_at is not null then
    perform private.api_error(409, 'not_current', 'Verify the current revision of this quotation.');
  end if;
  if p_status is null or p_status not in ('verified_exact', 'verified_edited', 'paraphrase', 'unverified', 'misattributed', 'disputed') then
    perform private.api_error(422, 'invalid_status', 'Choose a verification outcome.');
  end if;
  if p_reuse_status is null or p_reuse_status not in ('cleared', 'pending', 'restricted', 'unknown') then
    perform private.api_error(422, 'invalid_reuse_status', 'Record the reuse decision.');
  end if;
  if jsonb_typeof(coalesce(p_citation, 'null'::jsonb)) <> 'object'
     or jsonb_typeof(coalesce(p_evidence, 'null'::jsonb)) <> 'object'
     or jsonb_typeof(coalesce(p_scope, 'null'::jsonb)) <> 'object'
     or pg_column_size(p_citation) + pg_column_size(p_evidence) + pg_column_size(p_scope) > 32768 then
    perform private.api_error(422, 'invalid_evidence', 'Citation, evidence and scope must be objects under 32 KiB.');
  end if;
  if coalesce(btrim(p_evidence ->> 'rationale'), '') = '' then
    perform private.api_error(422, 'rationale_required', 'Explain how the quotation was checked.');
  end if;

  if p_status in ('verified_exact', 'verified_edited') then
    if coalesce(btrim(p_citation ->> 'locator'), '') = '' or coalesce(btrim(p_citation #>> '{edition,title}'), '') = '' then
      perform private.api_error(422, 'citation_incomplete', 'A verified quotation needs the edition and a page or section.');
    end if;
    if v_excerpt is null or coalesce(btrim(p_display_text), '') = '' then
      perform private.api_error(422, 'excerpt_required', 'Record the excerpt from the edition.');
    end if;
  end if;

  -- The hard gate: "exact" must be provably the same words as both the edition excerpt and the
  -- quotation revision being verified.
  if p_status = 'verified_exact'
     and (private.quote_fingerprint(v_excerpt) <> v_quote.normalized_hash
          or private.quote_fingerprint(p_display_text) <> v_quote.normalized_hash) then
    perform private.api_error(422, 'not_exact', 'The excerpt does not match the quotation word for word.');
  end if;

  insert into public.quotation_verifications (
    workspace_id, quote_id, status, display_text, resolved_citation, evidence, reuse_status, scope, reviewer_id, verifier_version
  ) values (
    v_quote.workspace_id, v_quote.id, p_status, nullif(p_display_text, ''), p_citation,
    case when v_excerpt is null then p_evidence
         else p_evidence || jsonb_build_object('excerptSha256', private.quote_fingerprint(v_excerpt)) end,
    p_reuse_status, p_scope, auth.uid(), p_verifier_version
  )
  returning * into v_verification;

  perform private.audit(v_quote.workspace_id, 'quote.verified', 'info',
    jsonb_build_object('quoteId', v_quote.id, 'verificationId', v_verification.id, 'status', p_status, 'reuse', p_reuse_status));
  return v_verification;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------------------------

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.proname <> 'readiness_probe'
  loop
    execute format('revoke all on function %s from public, anon', r.fn);
    execute format('grant execute on function %s to authenticated, service_role', r.fn);
  end loop;
end;
$$;

revoke execute on function private.create_default_sources() from authenticated;
revoke execute on function private.insert_quotation(uuid, uuid, text, text, text, text, text, text, text, text, jsonb, uuid, timestamptz) from authenticated;
revoke execute on function private.resolve_author(uuid, text) from authenticated;
