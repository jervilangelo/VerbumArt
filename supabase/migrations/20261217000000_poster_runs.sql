-- Phase 7 · poster render requests and a minimal worker claim/finish protocol.
--
-- Contract: MASTER_PLAN §8 (POST W/posters → job receipt) and §6 (claim, finish). Editors request
-- renders; the worker claims queued runs with FOR UPDATE SKIP LOCKED and finishes them. Phase 9
-- replaces this with private.background_jobs, leases, heartbeats and the scoped worker broker; the
-- request contract (pipeline_runs.kind = 'poster', policy_snapshot) stays.

alter table public.pipeline_runs
  add column claimed_at timestamptz,
  add column finished_at timestamptz,
  add column attempt integer not null default 0 check (attempt between 0 and 4);

create index pipeline_runs_queue_idx on public.pipeline_runs (kind, created_at) where state in ('queued', 'running');

/** Requests a poster render for a passing artwork match (editor). Returns the queued run. */
create function public.request_poster_render(
  p_workspace_id uuid,
  p_match_id uuid,
  p_template_id uuid,
  p_request_key text,
  p_focus text default 'center'
)
returns public.pipeline_runs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.pipeline_runs;
  v_verification uuid;
  v_quote uuid;
  v_eligible boolean;
  v_latest uuid;
  v_branding uuid;
  v_pending integer;
begin
  perform private.lock_workspace_for(p_workspace_id, 'editor');

  if p_request_key is null or char_length(p_request_key) not between 8 and 120 then
    perform private.api_error(422, 'invalid_request_key', 'Provide an idempotency key.');
  end if;
  -- §8 idempotency: the same key and body return the original run; a different body is a conflict.
  select * into v_run from public.pipeline_runs where workspace_id = p_workspace_id and request_key = p_request_key;
  if found then
    if v_run.kind <> 'poster'
      or v_run.policy_snapshot ->> 'matchId' is distinct from p_match_id::text
      or v_run.policy_snapshot ->> 'templateId' is distinct from p_template_id::text
      or v_run.policy_snapshot ->> 'focus' is distinct from coalesce(p_focus, 'center') then
      perform private.api_error(409, 'idempotency_conflict', 'This request key was already used for a different request.');
    end if;
    return v_run;
  end if;
  if p_focus is null or p_focus not in ('center', 'top', 'bottom', 'left', 'right') then
    perform private.api_error(422, 'invalid_focus', 'Choose a crop focus: center, top, bottom, left or right.');
  end if;

  select m.verification_id into v_verification
  from public.artwork_matches m
  join public.artwork_licenses l on l.workspace_id = m.workspace_id and l.id = m.license_id
  where m.workspace_id = p_workspace_id and m.id = p_match_id and m.passed and l.eligibility = 'eligible';
  if v_verification is null then
    perform private.api_error(422, 'match_not_usable', 'Choose an artwork match that passed every gate with eligible rights.');
  end if;
  select v.quote_id into v_quote from public.quotation_verifications v where v.id = v_verification;
  select o.eligible, o.verification_id into v_eligible, v_latest from public.quotation_overview o where o.id = v_quote;
  if not coalesce(v_eligible, false) or v_latest is distinct from v_verification then
    perform private.api_error(409, 'quote_not_eligible', 'The quotation changed since this match; find artwork again.');
  end if;
  if not exists (select 1 from public.poster_templates where workspace_id = p_workspace_id and id = p_template_id and enabled) then
    perform private.api_error(422, 'template_not_found', 'Choose an enabled template.');
  end if;
  select active_branding_id into v_branding from public.workspaces where id = p_workspace_id;

  -- §8 heavy-enqueue budget: at most 10 pending renders per workspace.
  select count(*) into v_pending from public.pipeline_runs
  where workspace_id = p_workspace_id and kind = 'poster' and state in ('queued', 'running');
  if v_pending >= 10 then
    perform private.api_error(429, 'too_many_pending', 'Ten renders are already waiting. Try again when they finish.');
  end if;

  insert into public.pipeline_runs (workspace_id, kind, mode, request_key, state, policy_snapshot, requested_by)
  values (
    p_workspace_id, 'poster', 'manual', p_request_key, 'queued',
    jsonb_build_object('schemaVersion', 1, 'matchId', p_match_id, 'templateId', p_template_id, 'brandingId', v_branding,
      'verificationId', v_verification, 'quoteId', v_quote, 'focus', p_focus),
    auth.uid()
  )
  returning * into v_run;

  perform private.audit(p_workspace_id, 'poster.requested', 'info', jsonb_build_object('runId', v_run.id, 'matchId', p_match_id));
  return v_run;
end;
$$;

/**
 * Worker only: claims the oldest queued poster run, or returns nothing. A run whose worker vanished
 * (running, claimed over 15 minutes ago) is reclaimed while attempts remain; after three attempts it
 * is left for an operator. Phase 9 replaces this with leases and heartbeats.
 */
create function public.claim_poster_run()
returns setof public.pipeline_runs
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    perform private.api_error(403, 'worker_only', 'Only the worker claims runs.');
  end if;
  return query
  update public.pipeline_runs r
  set state = 'running', claimed_at = now(), attempt = r.attempt + 1
  where r.id = (
    select q.id from public.pipeline_runs q
    where q.kind = 'poster'
      and (q.state = 'queued' or (q.state = 'running' and q.claimed_at < now() - interval '15 minutes' and q.attempt < 3))
    order by q.created_at, q.id
    for update skip locked
    limit 1
  )
  returning r.*;
end;
$$;

/** Worker only: finishes a running poster run with its outcome. */
create function public.finish_poster_run(p_run_id uuid, p_state text, p_summary jsonb)
returns public.pipeline_runs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.pipeline_runs;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    perform private.api_error(403, 'worker_only', 'Only the worker finishes runs.');
  end if;
  if p_state is null or p_state not in ('succeeded', 'review', 'failed') then
    perform private.api_error(422, 'invalid_state', 'Finish as succeeded, review or failed.');
  end if;
  if jsonb_typeof(coalesce(p_summary, 'null')) <> 'object' or pg_column_size(p_summary) > 8192 then
    perform private.api_error(422, 'invalid_summary', 'The summary must be an object under 8 KiB.');
  end if;
  update public.pipeline_runs
  set state = p_state, finished_at = now(), summary = summary || p_summary
  where id = p_run_id and kind = 'poster' and state = 'running'
  returning * into v_run;
  if not found then
    perform private.api_error(409, 'run_not_running', 'This run is not running.');
  end if;
  perform private.audit(v_run.workspace_id, 'poster.run_finished', case p_state when 'failed' then 'warn' else 'info' end,
    jsonb_build_object('runId', p_run_id, 'state', p_state, 'posterId', p_summary ->> 'posterId', 'code', p_summary ->> 'code'));
  return v_run;
end;
$$;

-- Explicit privileges for this migration's functions only (see 20261216000000_quality.sql).
revoke all on function public.request_poster_render(uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.request_poster_render(uuid, uuid, uuid, text, text) to authenticated, service_role;
revoke all on function public.claim_poster_run() from public, anon, authenticated;
grant execute on function public.claim_poster_run() to service_role;
revoke all on function public.finish_poster_run(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.finish_poster_run(uuid, text, jsonb) to service_role;

-- The worker reads what it renders and writes through RPCs only.
grant select on table public.pipeline_runs, public.artwork_matches, public.artwork_licenses, public.artworks,
  public.quotation_verifications, public.quotations, public.quotation_overview, public.branding_configs, public.workspaces
to service_role;
