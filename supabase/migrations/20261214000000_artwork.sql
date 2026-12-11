-- Phase 4 · artwork providers, artworks, license evidence, pipeline runs and ranked matches.
--
-- Contract: MASTER_PLAN §3 (artwork-curator), §4 (artwork discovery and ranking) and §5 (tables).
-- Same principles as earlier phases: deny by default, member SELECT under RLS, writes only through
-- definer RPCs. License evidence is append-only; matches are immutable records of a ranking run.

-- Forward fix for the Phase 3 migration: these validators raise errors through the volatile
-- private.api_error(), so they must not be declared IMMUTABLE (the planner could fold or skip them).
alter function private.validate_topics(jsonb) volatile;
alter function private.validate_permissions(jsonb) volatile;

create table public.artwork_providers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  adapter text not null check (adapter in ('aic', 'cleveland', 'met', 'commons')),
  enabled boolean not null default true,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  rights_mapping_version text not null default 'rights@1' check (char_length(rights_mapping_version) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (workspace_id, adapter),
  unique (workspace_id, id)
);

create table public.artworks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider_id uuid not null,
  external_id text not null check (external_id ~ '^[A-Za-z0-9._:-]{1,100}$'),
  -- {title, artist, date, institution, classification, medium, keywords[], altText}
  metadata jsonb not null check (jsonb_typeof(metadata) = 'object'),
  object_url text not null check (object_url ~ '^https://' and char_length(object_url) <= 1024),
  image_url text not null check (image_url ~ '^https://' and char_length(image_url) <= 1024),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  perceptual_hash text check (perceptual_hash is null or char_length(perceptual_hash) <= 64),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  cached_path text check (cached_path is null or char_length(cached_path) <= 256),
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider_id, external_id),
  unique (workspace_id, id),
  foreign key (workspace_id, provider_id) references public.artwork_providers (workspace_id, id)
);
create index artworks_sha_idx on public.artworks (workspace_id, sha256) where sha256 is not null;

create table public.artwork_licenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  artwork_id uuid not null,
  license_code text not null check (license_code in ('public-domain', 'CC0-1.0', 'restricted', 'unknown')),
  evidence_url text not null check (evidence_url ~ '^https://' and char_length(evidence_url) <= 1024),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'object'),
  scope jsonb not null default '{}'::jsonb check (jsonb_typeof(scope) = 'object'),
  checked_at timestamptz not null default now(),
  credit text not null check (char_length(credit) between 1 and 600),
  eligibility text not null check (eligibility in ('eligible', 'review', 'blocked')),
  -- Filled when the image bytes are fetched and hashed (Phase 5 renderer).
  asset_sha256 text check (asset_sha256 is null or asset_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, artwork_id, id),
  foreign key (workspace_id, artwork_id) references public.artworks (workspace_id, id),
  -- §4 initial allowlist: only documented public domain or CC0 can be eligible.
  check (eligibility <> 'eligible' or license_code in ('public-domain', 'CC0-1.0'))
);
create index artwork_licenses_artwork_idx on public.artwork_licenses (workspace_id, artwork_id, checked_at desc);

create table public.pipeline_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- schedule_id / connection_id / slot_date / due_at gain foreign keys with their tables (Phases 8–9).
  schedule_id uuid,
  connection_id uuid,
  slot_date date,
  due_at timestamptz,
  kind text not null check (kind in ('artwork_match', 'poster', 'publication')),
  mode text not null check (mode in ('manual', 'dry_run', 'autonomous', 'batch')),
  request_key text not null check (char_length(request_key) between 1 and 120),
  state text not null default 'queued' check (state in ('queued', 'running', 'succeeded', 'review', 'failed', 'cancelled')),
  policy_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(policy_snapshot) = 'object'),
  summary jsonb not null default '{}'::jsonb check (jsonb_typeof(summary) = 'object'),
  requested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, request_key),
  unique (workspace_id, id)
);
create index pipeline_runs_created_idx on public.pipeline_runs (workspace_id, created_at desc);
create index pipeline_runs_requester_idx on public.pipeline_runs (requested_by);

create table public.artwork_matches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  run_id uuid not null,
  verification_id uuid not null,
  artwork_id uuid not null,
  license_id uuid not null,
  ranker_version text not null check (char_length(ranker_version) between 1 and 40),
  rank integer not null check (rank between 1 and 24),
  score numeric(5, 2) not null check (score between 0 and 100),
  -- {semantic, context, crop, quality, recency} each 0–100
  subscores jsonb not null check (jsonb_typeof(subscores) = 'object'),
  passed boolean not null,
  blockers jsonb not null default '[]'::jsonb check (jsonb_typeof(blockers) = 'array'),
  -- {motif, mismatch, matchedMotifs[], interpretation}
  rationale jsonb not null check (jsonb_typeof(rationale) = 'object'),
  crop jsonb check (crop is null or jsonb_typeof(crop) = 'object'),
  created_at timestamptz not null default now(),
  unique (workspace_id, run_id, verification_id, artwork_id),
  unique (workspace_id, id),
  foreign key (workspace_id, run_id) references public.pipeline_runs (workspace_id, id),
  foreign key (workspace_id, verification_id) references public.quotation_verifications (workspace_id, id),
  foreign key (workspace_id, artwork_id) references public.artworks (workspace_id, id),
  -- The license must belong to the matched artwork (§5).
  foreign key (workspace_id, artwork_id, license_id) references public.artwork_licenses (workspace_id, artwork_id, id)
);
create index artwork_matches_verification_idx on public.artwork_matches (workspace_id, verification_id, score desc);

create trigger artwork_providers_touch before update on public.artwork_providers
  for each row execute function private.touch_updated_at();
create trigger artworks_touch before update on public.artworks
  for each row execute function private.touch_updated_at();
create trigger pipeline_runs_touch before update on public.pipeline_runs
  for each row execute function private.touch_updated_at();

-- Every workspace starts with the two §4 providers enabled; Met and Commons stay opt-in.
create function private.create_default_artwork_providers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.artwork_providers (workspace_id, adapter) values (new.id, 'aic'), (new.id, 'cleveland')
  on conflict (workspace_id, adapter) do nothing;
  return new;
end;
$$;

create trigger workspaces_default_artwork_providers
  after insert on public.workspaces
  for each row execute function private.create_default_artwork_providers();

insert into public.artwork_providers (workspace_id, adapter)
select w.id, a.adapter from public.workspaces w cross join (values ('aic'), ('cleveland')) as a (adapter)
on conflict (workspace_id, adapter) do nothing;

-- ---------------------------------------------------------------------------------------------
-- Row level security and grants
-- ---------------------------------------------------------------------------------------------

alter table public.artwork_providers enable row level security;
alter table public.artworks enable row level security;
alter table public.artwork_licenses enable row level security;
alter table public.pipeline_runs enable row level security;
alter table public.artwork_matches enable row level security;

revoke all on table public.artwork_providers, public.artworks, public.artwork_licenses, public.pipeline_runs,
  public.artwork_matches from anon, authenticated;
grant select on table public.artwork_providers, public.artworks, public.artwork_licenses, public.pipeline_runs,
  public.artwork_matches to authenticated;

create policy artwork_providers_select on public.artwork_providers for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy artworks_select on public.artworks for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy artwork_licenses_select on public.artwork_licenses for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy pipeline_runs_select on public.pipeline_runs for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy artwork_matches_select on public.artwork_matches for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));

-- ---------------------------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------------------------

create function public.set_artwork_provider(p_workspace_id uuid, p_adapter text, p_enabled boolean)
returns public.artwork_providers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_provider public.artwork_providers;
begin
  perform private.lock_workspace_for(p_workspace_id, 'admin');
  if p_adapter is null or p_adapter not in ('aic', 'cleveland', 'met', 'commons') then
    perform private.api_error(422, 'invalid_adapter', 'Choose a supported artwork provider.');
  end if;
  insert into public.artwork_providers (workspace_id, adapter, enabled)
  values (p_workspace_id, p_adapter, coalesce(p_enabled, false))
  on conflict (workspace_id, adapter) do update set enabled = excluded.enabled, version = public.artwork_providers.version + 1
  returning * into v_provider;
  perform private.audit(p_workspace_id, 'artwork.provider_updated', 'info',
    jsonb_build_object('adapter', p_adapter, 'enabled', v_provider.enabled));
  return v_provider;
end;
$$;

/**
 * Records one ranking run for an eligible quotation verification: upserts artworks, appends license
 * evidence and stores every ranked candidate. Re-checks what it stores: a candidate can only be
 * recorded as passing when its license is eligible public domain or CC0 and its scores clear the
 * §4 thresholds. Idempotent per request key.
 */
create function public.record_artwork_matches(
  p_workspace_id uuid,
  p_verification_id uuid,
  p_request_key text,
  p_ranker_version text,
  p_interpretation jsonb,
  p_candidates jsonb
)
returns public.pipeline_runs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.pipeline_runs;
  v_quote_id uuid;
  v_eligible boolean;
  v_latest uuid;
  v_candidate jsonb;
  v_provider_id uuid;
  v_artwork_id uuid;
  v_license_id uuid;
  v_sub jsonb;
  v_passed boolean;
  v_passes integer := 0;
begin
  perform private.lock_workspace_for(p_workspace_id, 'editor');

  if p_request_key is null or char_length(p_request_key) not between 8 and 120 then
    perform private.api_error(422, 'invalid_request_key', 'Provide an idempotency key.');
  end if;
  select * into v_run from public.pipeline_runs where workspace_id = p_workspace_id and request_key = p_request_key;
  if found then
    return v_run;
  end if;

  select v.quote_id into v_quote_id from public.quotation_verifications v
  where v.workspace_id = p_workspace_id and v.id = p_verification_id;
  if v_quote_id is null then
    perform private.api_error(404, 'verification_not_found', 'No such verification.');
  end if;
  select o.eligible, o.verification_id into v_eligible, v_latest from public.quotation_overview o where o.id = v_quote_id;
  if not coalesce(v_eligible, false) or v_latest is distinct from p_verification_id then
    perform private.api_error(409, 'quote_not_eligible', 'Only an eligible quotation''s current verification can be matched.');
  end if;

  if jsonb_typeof(p_candidates) <> 'array' or jsonb_array_length(p_candidates) > 24 then
    perform private.api_error(422, 'invalid_candidates', 'Record at most 24 candidates.');
  end if;
  if jsonb_typeof(coalesce(p_interpretation, 'null')) <> 'object' or pg_column_size(p_interpretation) > 8192 then
    perform private.api_error(422, 'invalid_interpretation', 'The interpretation must be an object under 8 KiB.');
  end if;
  if p_ranker_version is null or char_length(p_ranker_version) not between 1 and 40 then
    perform private.api_error(422, 'invalid_ranker_version', 'Record the ranker version.');
  end if;

  insert into public.pipeline_runs (workspace_id, kind, mode, request_key, state, policy_snapshot, requested_by)
  values (p_workspace_id, 'artwork_match', 'manual', p_request_key, 'running',
          jsonb_build_object('rankerVersion', p_ranker_version), auth.uid())
  returning * into v_run;

  for v_candidate in select value from jsonb_array_elements(p_candidates) loop
    select id into v_provider_id from public.artwork_providers
    where workspace_id = p_workspace_id and adapter = v_candidate ->> 'provider' and enabled;
    if v_provider_id is null then
      perform private.api_error(422, 'provider_unavailable', 'A candidate comes from a disabled or unknown provider.');
    end if;

    begin
      insert into public.artworks (workspace_id, provider_id, external_id, metadata, object_url, image_url, width, height, checked_at)
      values (
        p_workspace_id, v_provider_id, v_candidate ->> 'externalId', v_candidate -> 'metadata',
        v_candidate ->> 'objectUrl', v_candidate ->> 'imageUrl',
        (v_candidate ->> 'width')::integer, (v_candidate ->> 'height')::integer, now()
      )
      on conflict (workspace_id, provider_id, external_id) do update
      set metadata = excluded.metadata, object_url = excluded.object_url, image_url = excluded.image_url,
          width = excluded.width, height = excluded.height, checked_at = now()
      returning id into v_artwork_id;

      insert into public.artwork_licenses (workspace_id, artwork_id, license_code, evidence_url, evidence, credit, eligibility)
      values (
        p_workspace_id, v_artwork_id, v_candidate #>> '{license,code}', v_candidate #>> '{license,evidenceUrl}',
        v_candidate #> '{license,evidence}', v_candidate #>> '{license,credit}', v_candidate #>> '{license,eligibility}'
      )
      returning id into v_license_id;
    exception
      when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
        perform private.api_error(422, 'invalid_candidate', 'A candidate has invalid metadata or license evidence.');
    end;

    v_sub := v_candidate -> 'subscores';
    if jsonb_typeof(v_sub) <> 'object'
       or exists (
         select 1 from unnest(array['semantic', 'context', 'crop', 'quality', 'recency']) k
         where jsonb_typeof(v_sub -> k) <> 'number' or (v_sub ->> k)::numeric not between 0 and 100
       ) then
      perform private.api_error(422, 'invalid_scores', 'Every subscore must be a number from 0 to 100.');
    end if;

    v_passed := coalesce((v_candidate ->> 'passed')::boolean, false);
    -- Hard gate: a pass is only recordable for eligible rights and scores above every §4 threshold.
    if v_passed and not (
      v_candidate #>> '{license,eligibility}' = 'eligible'
      and (v_candidate ->> 'score')::numeric >= 78
      and (v_sub ->> 'semantic')::numeric >= 75
      and (v_sub ->> 'context')::numeric >= 70
      and (v_sub ->> 'crop')::numeric >= 65
      and (v_sub ->> 'recency')::numeric > 0
    ) then
      perform private.api_error(422, 'inconsistent_pass', 'A passing candidate must have eligible rights and clear every threshold.');
    end if;
    if v_passed then v_passes := v_passes + 1; end if;

    begin
      insert into public.artwork_matches (
        workspace_id, run_id, verification_id, artwork_id, license_id, ranker_version, rank, score, subscores,
        passed, blockers, rationale, crop
      ) values (
        p_workspace_id, v_run.id, p_verification_id, v_artwork_id, v_license_id, p_ranker_version,
        (v_candidate ->> 'rank')::integer, (v_candidate ->> 'score')::numeric, v_sub, v_passed,
        coalesce(v_candidate -> 'blockers', '[]'::jsonb),
        jsonb_build_object('motif', v_candidate #> '{rationale,motif}', 'mismatch', v_candidate #> '{rationale,mismatch}',
          'matchedMotifs', coalesce(v_candidate #> '{rationale,matchedMotifs}', '[]'::jsonb), 'interpretation', p_interpretation),
        v_candidate -> 'crop'
      );
    exception
      when unique_violation then
        perform private.api_error(422, 'duplicate_candidate', 'The same artwork appears twice in one run.');
      when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
        perform private.api_error(422, 'invalid_candidate', 'A candidate has an invalid rank or score.');
    end;
  end loop;

  update public.pipeline_runs
  set state = case when v_passes > 0 then 'succeeded' else 'review' end,
      summary = jsonb_build_object('candidates', jsonb_array_length(p_candidates), 'passing', v_passes, 'quoteId', v_quote_id)
  where id = v_run.id
  returning * into v_run;

  perform private.audit(p_workspace_id, 'artwork.matched', 'info',
    jsonb_build_object('runId', v_run.id, 'verificationId', p_verification_id, 'candidates', jsonb_array_length(p_candidates), 'passing', v_passes));
  return v_run;
end;
$$;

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

revoke execute on function private.create_default_artwork_providers() from authenticated;
