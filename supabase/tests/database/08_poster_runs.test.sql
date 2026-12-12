-- Phase 7: poster render requests (editor), idempotency, eligibility, the pending budget and the
-- worker-only claim/finish protocol.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(p_email text) returns void language plpgsql as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where email = p_email;
  perform set_config('request.jwt.claims', json_build_object('sub', v_id, 'role', 'authenticated', 'email', p_email,
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_worker() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;

create table pg_temp.ids (k text primary key, v uuid);
grant all on pg_temp.ids to authenticated, service_role;
create function pg_temp.id(p_key text) returns uuid language sql stable as $$ select v from pg_temp.ids where k = p_key $$;

insert into auth.users (id, aud, role, email, email_confirmed_at) values
  (gen_random_uuid(), 'authenticated', 'authenticated', 'pr-owner@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'pr-viewer@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'pr-outsider@test.local', now());

select pg_temp.login('pr-owner@test.local');
insert into pg_temp.ids select 'ws', id from public.create_workspace('Runs Test', 'runs-test', 'UTC');
reset role;
insert into public.workspace_members (workspace_id, user_id, role)
select pg_temp.id('ws'), id, 'viewer' from auth.users where email = 'pr-viewer@test.local';

-- An eligible quotation with a passing, rights-eligible match; and a match that did not pass.
create function pg_temp.make_match(p_key text, p_passed boolean, p_eligibility text) returns void language plpgsql security definer as $$
declare v_ws uuid := pg_temp.id('ws'); v_src uuid; v_q uuid; v_v uuid; v_run uuid; v_p uuid; v_a uuid; v_l uuid; v_m uuid;
begin
  select id into v_src from public.quotation_sources where workspace_id = v_ws limit 1;
  insert into public.quotations (workspace_id, source_id, claimed_author, raw_text, normalized_hash)
    values (v_ws, v_src, 'Ada', 'Quote ' || p_key, private.quote_fingerprint('Quote ' || p_key)) returning id into v_q;
  insert into public.quotation_verifications (workspace_id, quote_id, status, display_text, reuse_status, verifier_version, resolved_citation)
    values (v_ws, v_q, 'verified_exact', 'Quote ' || p_key, 'cleared', 'test',
      '{"locator":"p. 1","edition":{"title":"First"},"authorConfirmed":true}') returning id into v_v;
  insert into public.pipeline_runs (workspace_id, kind, mode, request_key, state) values (v_ws, 'artwork_match', 'manual', 'match-' || p_key, 'succeeded') returning id into v_run;
  select id into v_p from public.artwork_providers where workspace_id = v_ws and adapter = 'aic';
  insert into public.artworks (workspace_id, provider_id, external_id, metadata, object_url, image_url)
    values (v_ws, v_p, 'x' || md5(p_key), '{}', 'https://a', 'https://a') returning id into v_a;
  insert into public.artwork_licenses (workspace_id, artwork_id, license_code, evidence_url, evidence, credit, eligibility)
    values (v_ws, v_a, 'public-domain', 'https://a', '{}', 'Credit.', p_eligibility) returning id into v_l;
  insert into public.artwork_matches (workspace_id, run_id, verification_id, artwork_id, license_id, ranker_version, rank, score, subscores, passed, rationale)
    values (v_ws, v_run, v_v, v_a, v_l, 'ranker@1', 1, 85, '{}', p_passed, '{}') returning id into v_m;
  insert into pg_temp.ids values (p_key, v_m), (p_key || '-quote', v_q);
end $$;
select pg_temp.make_match('good', true, 'eligible');
select pg_temp.make_match('failed', false, 'eligible');
insert into pg_temp.ids select 'template', id from public.poster_templates where workspace_id = pg_temp.id('ws');

select ok((select eligible from public.quotation_overview where id = pg_temp.id('good-quote')), 'fixture quotation is eligible');

-- Role and tenancy ------------------------------------------------------------------------------------
select pg_temp.login('pr-viewer@test.local');
select throws_ok(format($$ select public.request_poster_render(%L, %L, %L, 'viewer-request-1') $$, pg_temp.id('ws'), pg_temp.id('good'), pg_temp.id('template')),
  'PT403', 'insufficient_role', 'viewers cannot request renders');
select throws_ok($$ select * from public.claim_poster_run() $$, '42501', null, 'members cannot claim runs');
reset role;

select pg_temp.login('pr-outsider@test.local');
select throws_ok(format($$ select public.request_poster_render(%L, %L, %L, 'outsider-request') $$, pg_temp.id('ws'), pg_temp.id('good'), pg_temp.id('template')),
  'PT404', 'workspace_not_found', 'outsiders cannot see the workspace');
reset role;

-- Validation ------------------------------------------------------------------------------------------
select pg_temp.login('pr-owner@test.local');
select throws_ok(format($$ select public.request_poster_render(%L, %L, %L, 'bad-match-req') $$, pg_temp.id('ws'), pg_temp.id('failed'), pg_temp.id('template')),
  'PT422', 'match_not_usable', 'a match that did not pass is refused');
select throws_ok(format($$ select public.request_poster_render(%L, %L, %L, 'bad-template-req') $$, pg_temp.id('ws'), pg_temp.id('good'), gen_random_uuid()),
  'PT422', 'template_not_found', 'an unknown template is refused');
select throws_ok(format($$ select public.request_poster_render(%L, %L, %L, 'bad-focus-req', 'diagonal') $$, pg_temp.id('ws'), pg_temp.id('good'), pg_temp.id('template')),
  'PT422', 'invalid_focus', 'an unknown crop focus is refused');

-- Request and idempotency -------------------------------------------------------------------------------
insert into pg_temp.ids select 'run1', id from public.request_poster_render(pg_temp.id('ws'), pg_temp.id('good'), pg_temp.id('template'), 'request-key-1', 'top');
select is((select state from public.pipeline_runs where id = pg_temp.id('run1')), 'queued', 'a render is queued');
select is((select policy_snapshot ->> 'focus' from public.pipeline_runs where id = pg_temp.id('run1')), 'top', 'the snapshot records the focus');
select is((select id from public.request_poster_render(pg_temp.id('ws'), pg_temp.id('good'), pg_temp.id('template'), 'request-key-1', 'top')),
  pg_temp.id('run1'), 'the same key and body return the same run');
select throws_ok(format($$ select public.request_poster_render(%L, %L, %L, 'request-key-1', 'bottom') $$, pg_temp.id('ws'), pg_temp.id('good'), pg_temp.id('template')),
  'PT409', 'idempotency_conflict', 'the same key with a different body conflicts');
select ok(exists (select 1 from public.execution_logs where workspace_id = pg_temp.id('ws') and event = 'poster.requested'), 'requests are audited');
select throws_ok(format($$ update public.pipeline_runs set state = 'succeeded' where id = %L $$, pg_temp.id('run1')),
  '42501', null, 'members cannot change runs directly');
reset role;

-- Stale approvals: a newer verification invalidates the match --------------------------------------
insert into public.quotation_verifications (workspace_id, quote_id, status, display_text, reuse_status, verifier_version, resolved_citation)
values (pg_temp.id('ws'), pg_temp.id('good-quote'), 'verified_exact', 'Quote good', 'cleared', 'test',
  '{"locator":"p. 2","edition":{"title":"Second"},"authorConfirmed":true}');
select pg_temp.login('pr-owner@test.local');
select throws_ok(format($$ select public.request_poster_render(%L, %L, %L, 'after-reverify') $$, pg_temp.id('ws'), pg_temp.id('good'), pg_temp.id('template')),
  'PT409', 'quote_not_eligible', 'a match from an older verification cannot be rendered');
reset role;

-- Worker protocol ---------------------------------------------------------------------------------------
select pg_temp.as_worker();
-- Every relation the worker reads (workers/posters/process.ts), including the view's joined tables.
select lives_ok($$ select eligible, normalized_hash, claimed_author from public.quotation_overview limit 1 $$, 'the worker reads the quotation overview');
select lives_ok($$ select 1 from public.artwork_matches, public.artworks, public.artwork_licenses, public.quotation_verifications,
  public.poster_templates, public.branding_configs, public.workspaces limit 1 $$, 'the worker reads its other inputs');
select is((select id from public.claim_poster_run()), pg_temp.id('run1'), 'the worker claims the queued run');
select is((select state || ':' || attempt from public.pipeline_runs where id = pg_temp.id('run1')), 'running:1', 'a claimed run is running, attempt 1');
select is((select count(*)::int from public.claim_poster_run()), 0, 'a running run is not claimed twice');
select throws_ok(format($$ select public.finish_poster_run(%L, 'cancelled', '{}') $$, pg_temp.id('run1')),
  'PT422', 'invalid_state', 'finish states are limited');
select throws_ok(format($$ select public.finish_poster_run(%L, 'succeeded', '[]') $$, pg_temp.id('run1')),
  'PT422', 'invalid_summary', 'the summary must be an object');
select lives_ok(format($$ select public.finish_poster_run(%L, 'review', '{"posterId":null,"code":"review"}') $$, pg_temp.id('run1')), 'the worker finishes the run');
select is((select state from public.pipeline_runs where id = pg_temp.id('run1')), 'review', 'the outcome is recorded');
select ok((select finished_at is not null from public.pipeline_runs where id = pg_temp.id('run1')), 'finish time is recorded');
select throws_ok(format($$ select public.finish_poster_run(%L, 'failed', '{}') $$, pg_temp.id('run1')),
  'PT409', 'run_not_running', 'a finished run cannot be finished again');

-- A vanished worker's run is reclaimed after 15 minutes.
reset role;
update public.pipeline_runs set state = 'running', claimed_at = now() - interval '20 minutes', attempt = 1, finished_at = null where id = pg_temp.id('run1');
select pg_temp.as_worker();
select is((select attempt from public.claim_poster_run()), 2, 'a stale running run is reclaimed with the next attempt');
reset role;
update public.pipeline_runs set claimed_at = now() - interval '20 minutes', attempt = 3 where id = pg_temp.id('run1');
select pg_temp.as_worker();
select is((select count(*)::int from public.claim_poster_run()), 0, 'a run is not reclaimed after three attempts');
reset role;

-- Pending budget ----------------------------------------------------------------------------------------
create function pg_temp.fill_queue() returns void language plpgsql security definer as $$
begin
  insert into public.pipeline_runs (workspace_id, kind, mode, request_key, state)
  select pg_temp.id('ws'), 'poster', 'manual', 'filler-' || g, 'queued' from generate_series(1, 9) g;
end $$;
select pg_temp.fill_queue();
-- A fresh eligible match (the earlier one is stale after reverification).
select pg_temp.make_match('fresh', true, 'eligible');
select pg_temp.login('pr-owner@test.local');
select throws_ok(format($$ select public.request_poster_render(%L, %L, %L, 'over-budget-req') $$, pg_temp.id('ws'), pg_temp.id('fresh'), pg_temp.id('template')),
  'PT429', 'too_many_pending', 'at most ten renders wait per workspace');
reset role;

-- Privileges --------------------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.request_poster_render(uuid, uuid, uuid, text, text)', 'execute'), 'anon cannot request');
select ok(not has_function_privilege('authenticated', 'public.claim_poster_run()', 'execute'), 'authenticated cannot claim');
select ok(not has_function_privilege('authenticated', 'public.finish_poster_run(uuid, text, jsonb)', 'execute'), 'authenticated cannot finish');

select * from finish();
rollback;
