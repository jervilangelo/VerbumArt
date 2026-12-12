-- Phase 6 · quality checks for generated posters, editorial resolution of soft flags.
--
-- Contract: MASTER_PLAN §4 ("Render and quality gates") and §5 (generated_posters.qc_status,
-- qc_metrics). The worker records each check (append-only, one row per attempt); editors may
-- resolve soft flags with evidence; hard failures can never be overridden. A poster is approvable
-- only when its qc_status is 'passed'.

create function private.quality_hard_gates()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'dimensions', 'network_requests', 'quote_text_mismatch', 'attribution_mismatch', 'quote_overflow',
    'attribution_overflow', 'text_out_of_bounds', 'text_collision', 'missing_glyphs', 'contrast_below_minimum',
    'upscale_beyond_limit', 'quote_not_eligible', 'rights_not_eligible', 'duplicate_quote', 'artwork_recently_used',
    'match_not_passed'
  ];
$$;

create function private.quality_soft_flags()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['weak_pairing', 'text_panel_variant', 'quote_at_floor_size', 'rights_evidence_stale'];
$$;

create table public.poster_quality_checks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  poster_id uuid not null,
  seq bigint generated always as identity,
  attempt integer not null check (attempt between 0 and 2),
  checker_version text not null check (char_length(checker_version) between 1 and 40),
  verdict text not null check (verdict in ('eligible', 'review', 'blocked')),
  hard_failures jsonb not null check (jsonb_typeof(hard_failures) = 'array'),
  soft_flags jsonb not null check (jsonb_typeof(soft_flags) = 'array'),
  results jsonb not null check (jsonb_typeof(results) = 'array'),
  metrics jsonb not null check (jsonb_typeof(metrics) = 'object'),
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, poster_id) references public.generated_posters (workspace_id, id),
  check ((verdict = 'blocked') = (jsonb_array_length(hard_failures) > 0)),
  check (verdict <> 'review' or jsonb_array_length(soft_flags) > 0)
);
create index poster_quality_checks_poster_idx on public.poster_quality_checks (workspace_id, poster_id, seq desc);

create table public.poster_flag_resolutions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  check_id uuid not null,
  flag text not null,
  evidence text not null check (char_length(btrim(evidence)) between 10 and 2000),
  resolved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, check_id, flag),
  foreign key (workspace_id, check_id) references public.poster_quality_checks (workspace_id, id)
);
create index poster_flag_resolutions_resolver_idx on public.poster_flag_resolutions (resolved_by);

alter table public.poster_quality_checks enable row level security;
alter table public.poster_flag_resolutions enable row level security;

revoke all on table public.poster_quality_checks, public.poster_flag_resolutions from anon, authenticated;
grant select on table public.poster_quality_checks, public.poster_flag_resolutions to authenticated, service_role;

create policy poster_quality_checks_select on public.poster_quality_checks for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy poster_flag_resolutions_select on public.poster_flag_resolutions for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));

/** Records one quality check (worker only) and sets the poster's qc_status from it. */
create function public.record_quality_check(
  p_workspace_id uuid,
  p_poster_id uuid,
  p_attempt integer,
  p_report jsonb
)
returns public.poster_quality_checks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sha text;
  v_check public.poster_quality_checks;
  v_hard jsonb := p_report -> 'hardFailures';
  v_soft jsonb := p_report -> 'softFlags';
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    perform private.api_error(403, 'worker_only', 'Only the worker records quality checks.');
  end if;

  select sha256 into v_sha from public.generated_posters where workspace_id = p_workspace_id and id = p_poster_id;
  if v_sha is null then
    perform private.api_error(404, 'poster_not_found', 'No such poster.');
  end if;
  if jsonb_typeof(p_report) <> 'object' or p_report ->> 'posterSha256' is distinct from v_sha then
    perform private.api_error(422, 'report_mismatch', 'The report does not describe this poster.');
  end if;
  if jsonb_typeof(v_hard) <> 'array' or jsonb_typeof(v_soft) <> 'array'
     or exists (select 1 from jsonb_array_elements_text(v_hard) g where g <> all (private.quality_hard_gates()))
     or exists (select 1 from jsonb_array_elements_text(v_soft) f where f <> all (private.quality_soft_flags())) then
    perform private.api_error(422, 'unknown_gate', 'The report names an unknown gate.');
  end if;
  if p_report ->> 'verdict' is distinct from (
    case when jsonb_array_length(v_hard) > 0 then 'blocked' when jsonb_array_length(v_soft) > 0 then 'review' else 'eligible' end
  ) then
    perform private.api_error(422, 'inconsistent_verdict', 'The verdict does not follow from the failures.');
  end if;

  begin
    insert into public.poster_quality_checks (workspace_id, poster_id, attempt, checker_version, verdict, hard_failures, soft_flags, results, metrics)
    values (p_workspace_id, p_poster_id, p_attempt, p_report ->> 'checkerVersion', p_report ->> 'verdict', v_hard, v_soft,
            coalesce(p_report -> 'results', '[]'::jsonb), coalesce(p_report -> 'metrics', '{}'::jsonb))
    returning * into v_check;
  exception when check_violation or not_null_violation then
    perform private.api_error(422, 'invalid_report', 'The quality report is malformed.');
  end;

  update public.generated_posters
  set qc_status = case v_check.verdict when 'eligible' then 'passed' when 'review' then 'review' else 'failed' end,
      qc_metrics = v_check.metrics || jsonb_build_object('checkId', v_check.id, 'verdict', v_check.verdict)
  where workspace_id = p_workspace_id and id = p_poster_id;

  perform private.audit(p_workspace_id, 'poster.quality_checked', case v_check.verdict when 'blocked' then 'warn' else 'info' end,
    jsonb_build_object('posterId', p_poster_id, 'checkId', v_check.id, 'verdict', v_check.verdict, 'hardFailures', v_hard));
  return v_check;
end;
$$;

/**
 * Resolves a soft flag on a poster's latest check with evidence (editor). Hard gates cannot be
 * overridden by anyone (§4). When nothing remains open, the poster becomes approvable.
 */
create function public.resolve_quality_flag(p_poster_id uuid, p_flag text, p_evidence text)
returns public.generated_posters
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_check public.poster_quality_checks;
  v_open integer;
  v_poster public.generated_posters;
begin
  perform private.require_user();
  select workspace_id into v_workspace_id from public.generated_posters where id = p_poster_id;
  if v_workspace_id is null then
    perform private.api_error(404, 'poster_not_found', 'No such poster.');
  end if;
  perform private.lock_workspace_for(v_workspace_id, 'editor');

  if p_flag = any (private.quality_hard_gates()) then
    perform private.api_error(422, 'hard_gate_not_overridable', 'Hard quality failures cannot be overridden. Render again or choose other inputs.');
  end if;
  if p_flag is null or p_flag <> all (private.quality_soft_flags()) then
    perform private.api_error(422, 'unknown_flag', 'Unknown quality flag.');
  end if;
  if p_evidence is null or char_length(btrim(p_evidence)) not between 10 and 2000 then
    perform private.api_error(422, 'evidence_required', 'Explain, in at least 10 characters, why this flag is acceptable.');
  end if;

  select * into v_check from public.poster_quality_checks
  where workspace_id = v_workspace_id and poster_id = p_poster_id order by seq desc limit 1;
  if not found or v_check.verdict <> 'review' or not (v_check.soft_flags ? p_flag) then
    perform private.api_error(409, 'flag_not_open', 'This flag is not open on the poster''s latest check.');
  end if;

  begin
    insert into public.poster_flag_resolutions (workspace_id, check_id, flag, evidence, resolved_by)
    values (v_workspace_id, v_check.id, p_flag, btrim(p_evidence), auth.uid());
  exception when unique_violation then
    perform private.api_error(409, 'already_resolved', 'This flag is already resolved.');
  end;

  select count(*) into v_open from jsonb_array_elements_text(v_check.soft_flags) f
  where not exists (select 1 from public.poster_flag_resolutions r where r.check_id = v_check.id and r.flag = f);

  update public.generated_posters
  set qc_status = case when v_open = 0 then 'passed' else 'review' end
  where id = p_poster_id
  returning * into v_poster;

  perform private.audit(v_workspace_id, 'poster.flag_resolved', 'info',
    jsonb_build_object('posterId', p_poster_id, 'checkId', v_check.id, 'flag', p_flag, 'remaining', v_open));
  return v_poster;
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

-- Internal functions are never callable by signed-in users. Earlier migrations each re-granted
-- every function before revoking only their own internals, which re-exposed internals revoked by
-- the migrations before them (not reachable over the Data API, since `private` is not exposed,
-- but wrong). This list is the single source of truth from here on; pgTAP asserts it.
revoke execute on function private.handle_new_user() from authenticated;
revoke execute on function private.touch_updated_at() from authenticated;
revoke execute on function private.create_default_sources() from authenticated;
revoke execute on function private.create_default_artwork_providers() from authenticated;
revoke execute on function private.create_default_templates() from authenticated;
revoke execute on function private.insert_quotation(uuid, uuid, text, text, text, text, text, text, text, text, jsonb, uuid, timestamptz) from authenticated;
revoke execute on function private.resolve_author(uuid, text) from authenticated;
-- Worker-only RPCs.
revoke execute on function public.register_generated_poster(uuid, uuid, uuid, uuid, uuid, text, text, text, text, integer, integer, jsonb) from authenticated;
revoke execute on function public.record_quality_check(uuid, uuid, integer, jsonb) from authenticated;
